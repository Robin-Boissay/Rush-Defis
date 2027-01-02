import { generateInviteCode } from '../../lib/format';
import type { CompressedImage } from '../../lib/imageCompression';
import { parseInviteCode } from '../../lib/inviteCode';
import {
  computeFriendsLeague,
  getLeaguePeriodLabel,
  sortLeagueMembers,
} from '../../lib/leagues';
import {
  buildSharedSessionsOverview,
  computeAchievementsFromAggregatedStats,
  sanitizeFeaturedHighlights,
} from '../../lib/profileHighlights';
import { canLogProgressForSession, getSessionElapsedSeconds } from '../../lib/stats';
import { supabase } from '../../lib/supabase';
import { buildDuplicateSessionInput, type DuplicateSessionOptions } from '../../lib/templates';
import type {
  Challenge, CreateChallengeDraft, CreateSessionInput, ExerciseDefinition, FeaturedHighlight,
  FriendAggregatedStats, FriendProfileOverview, FriendsLeagueData, Friendship, LeagueMemberRow,
  LeaguePeriod, Profile, ProgressLog, ProgressLogReaction, Session, SessionBundle, SessionMode,
  SessionParticipant, SessionRankingRule, SessionSummary,
} from '../../types';
import {
  SIGNED_PHOTO_TTL_SECONDS, buildSessionDetailsPatch, buildSessionModePatch,
  buildSessionStatusPatch, buildSessionSummary, cloneCanonicalExercises,
  createSessionResyncController, formatSessionWriteError, groupBySessionId,
  isRankingRuleSchemaError, isStoragePhotoPath, normalizeChallengeRow,
  resolveDraftExerciseId, resolveSessionRankingRule, sanitizeChallengeDraft,
  type SessionSummaryLogRow, uid,
} from './helpers';
import type {
  AddProgressLogParams,
  DataRepository,
  SessionDetailsUpdate,
  SessionStatusAction,
  ToggleLogReactionParams,
} from './types';

interface RpcFriendProfilePayload {
  profile: Profile;
  friendship_since: string | null;
  stats: {
    total_sessions?: number;
    completed_sessions?: number;
    group_sessions_count?: number;
    total_hours_played?: number;
    avg_completion_pct?: number;
    total_actions?: number;
    total_reps?: number;
    total_photos?: number;
    total_timer_seconds?: number;
    perfect_sessions_count?: number;
    mvp_wins_count?: number;
    totals_by_unit?: { unit: string; total: number }[];
    totals_by_exercise?: {
      key: string;
      exercise_id?: string | null;
      label: string;
      kind: 'counter' | 'timer';
      unit: string;
      total: number;
    }[];
  };
  shared_session_ids?: string[];
}

interface RpcLeagueMemberPayload {
  profile: Profile;
  is_self?: boolean;
  total_sessions?: number;
  completed_sessions?: number;
  total_hours_played?: number;
  total_reps?: number;
  total_actions?: number;
  active_week_streak?: number;
  mvp_wins_count?: number;
  top_exercise_label?: string | null;
}

interface RpcFriendsLeaguePayload {
  period?: string;
  generated_at?: string;
  members?: RpcLeagueMemberPayload[];
}

function getClient() {
  if (!supabase) {
    throw new Error('Client Supabase non configuré.');
  }
  return supabase;
}

async function resolvePhotoUrls(logs: ProgressLog[]): Promise<ProgressLog[]> {
  const client = getClient();
  const withPhotos = logs.filter((l) => isStoragePhotoPath(l.photo_path));
  if (withPhotos.length === 0) {
    return logs.map((l) => ({ ...l, photo_url: l.photo_path || null }));
  }

  const paths = Array.from(new Set(withPhotos.map((l) => l.photo_path!)));
  const { data } = await client.storage
    .from('challenge-photos')
    .createSignedUrls(paths, SIGNED_PHOTO_TTL_SECONDS);
  const urlMap = new Map<string, string>();
  if (data) {
    for (const item of data) {
      if (item.path && item.signedUrl) {
        urlMap.set(item.path, item.signedUrl);
      }
    }
  }

  return logs.map((l) => ({
    ...l,
    photo_url: l.photo_path ? urlMap.get(l.photo_path) || l.photo_path : null,
  }));
}

export const supabaseRepository: DataRepository = {
  async refreshSignedPhotoUrl(photoPath: string): Promise<string | null> {
    const trimmed = photoPath.trim();
    if (!trimmed) return null;
    if (!isStoragePhotoPath(trimmed)) {
      return null;
    }

    const client = getClient();
    const { data, error } = await client.storage
      .from('challenge-photos')
      .createSignedUrl(trimmed, SIGNED_PHOTO_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      return null;
    }

    return data.signedUrl;
  },

  // ======================== AUTH & PROFILE ========================
  async getCurrentProfile(): Promise<Profile | null> {
    const client = getClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) return null;

    const isGuest = Boolean(user.is_anonymous);

    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (error || !data) {
      // Si le trigger n'a pas encore exécuté ou profil absent
      const displayName =
        (user.user_metadata?.full_name as string) ||
        (user.user_metadata?.name as string) ||
        user.email?.split('@')[0] ||
        (isGuest ? 'Invité' : 'Joueur');
      const fallbackCode = `${isGuest ? 'INVITE' : 'RUSH'}#${Math.floor(1000 + Math.random() * 9000)}`;
      const { data: inserted } = await client
        .from('profiles')
        .upsert({
          id: user.id,
          display_name: displayName,
          avatar_url: (user.user_metadata?.avatar_url as string) || null,
          friend_code: fallbackCode,
        })
        .select()
        .single();
      return inserted
        ? {
            ...(inserted as Profile),
            email: user.email,
            is_guest: isGuest,
            featured_highlights: sanitizeFeaturedHighlights(
              (inserted as Profile).featured_highlights,
            ),
          }
        : null;
    }

    const row = data as Profile;
    return {
      ...row,
      email: user.email,
      is_guest: isGuest,
      featured_highlights: sanitizeFeaturedHighlights(row.featured_highlights),
    };
  },

  async signInWithGoogle(): Promise<void> {
    const client = getClient();
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (error) throw error;
  },

  async signInAsGuest(displayName: string): Promise<Profile> {
    const cleanName = displayName.trim().slice(0, 32);
    if (!cleanName) {
      throw new Error('Choisis un pseudo pour continuer en invité.');
    }

    const client = getClient();
    const { data: authData, error: authErr } = await client.auth.signInAnonymously({
      options: {
        data: {
          full_name: cleanName,
        },
      },
    });
    if (authErr) {
      const msg = (authErr.message || '').toLowerCase();
      if (
        msg.includes('anonymous') &&
        (msg.includes('disabled') || msg.includes('not enabled') || msg.includes('forbidden'))
      ) {
        throw new Error(
          'La connexion en invité n’est pas encore activée sur ce serveur (active « Anonymous Sign-Ins » dans Supabase Auth).',
        );
      }
      throw new Error(authErr.message || 'Impossible de créer une session invité.');
    }

    const user = authData.user;
    if (!user) {
      throw new Error('Impossible de créer une session invité.');
    }

    const { data: existingProfile } = await client
      .from('profiles')
      .select('friend_code')
      .eq('id', user.id)
      .maybeSingle();

    const friendCode =
      (existingProfile as { friend_code?: string } | null)?.friend_code ||
      `INVITE#${Math.floor(1000 + Math.random() * 9000)}`;

    const { data: upserted, error: upsertErr } = await client
      .from('profiles')
      .upsert(
        {
          id: user.id,
          display_name: cleanName,
          friend_code: friendCode,
        },
        { onConflict: 'id' },
      )
      .select('*')
      .single();

    if (upsertErr || !upserted) {
      throw upsertErr || new Error('Impossible d’initialiser le profil invité.');
    }

    const row = upserted as Profile;
    return {
      ...row,
      email: user.email,
      is_guest: true,
      featured_highlights: sanitizeFeaturedHighlights(row.featured_highlights),
    };
  },

  async linkGoogleAccount(): Promise<void> {
    const client = getClient();
    const { error } = await client.auth.linkIdentity({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/profile?tab=settings`,
      },
    });
    if (error) throw error;
  },

  async signOut(): Promise<void> {
    const client = getClient();
    await client.auth.signOut();
  },

  async updateProfile(userId: string, displayName: string): Promise<Profile> {
    const trimmed = displayName.trim();
    if (!trimmed) throw new Error('Le pseudo ne peut pas être vide.');

    const client = getClient();
    const { data, error } = await client
      .from('profiles')
      .update({ display_name: trimmed })
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;
    const updated = data as Profile;
    return {
      ...updated,
      featured_highlights: sanitizeFeaturedHighlights(updated.featured_highlights),
    };
  },

  async updateAvatar(
    userId: string,
    avatar: CompressedImage | string | null,
  ): Promise<Profile> {
    const client = getClient();
    let nextAvatarUrl: string | null;

    if (avatar === null) {
      nextAvatarUrl = null;
    } else if (typeof avatar === 'string') {
      const trimmed = avatar.trim();
      nextAvatarUrl = trimmed.length > 0 ? trimmed : null;
    } else {
      const ext =
        avatar.mimeType === 'image/webp'
          ? 'webp'
          : avatar.mimeType === 'image/png'
            ? 'png'
            : 'jpg';
      const storagePath = `${userId}/avatar-${Date.now()}.${ext}`;
      const { error: uploadErr } = await client.storage
        .from('avatars')
        .upload(storagePath, avatar.blob, {
          contentType: avatar.mimeType,
          upsert: true,
        });
      if (uploadErr) throw uploadErr;

      const { data: publicData } = client.storage.from('avatars').getPublicUrl(storagePath);
      nextAvatarUrl = publicData.publicUrl;
    }

    const { data, error } = await client
      .from('profiles')
      .update({ avatar_url: nextAvatarUrl })
      .eq('id', userId)
      .select('*')
      .single();
    if (error) throw error;

    const updated = data as Profile;
    return {
      ...updated,
      featured_highlights: sanitizeFeaturedHighlights(updated.featured_highlights),
    };
  },

  async updateFeaturedHighlights(
    userId: string,
    highlights: FeaturedHighlight[],
  ): Promise<Profile> {
    const clean = sanitizeFeaturedHighlights(highlights);
    const client = getClient();
    const { data, error } = await client
      .from('profiles')
      .update({ featured_highlights: clean })
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;
    const updated = data as Profile;
    return {
      ...updated,
      featured_highlights: sanitizeFeaturedHighlights(updated.featured_highlights),
    };
  },

  // ======================== FRIENDS ========================
  async listFriendships(userId: string): Promise<Friendship[]> {
    const client = getClient();
    const { data, error } = await client
      .from('friendships')
      .select('*')
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
      .order('created_at', { ascending: false });
    if (error) throw error;

    const rows = (data || []) as Friendship[];
    const otherIds = Array.from(
      new Set(rows.map((r) => (r.requester_id === userId ? r.addressee_id : r.requester_id))),
    );
    if (otherIds.length === 0) return [];

    const { data: profiles } = await client.from('profiles').select('*').in('id', otherIds);
    const profileMap = new Map(((profiles || []) as Profile[]).map((p) => [p.id, p]));

    return rows.map((r) => ({
      ...r,
      friend: profileMap.get(r.requester_id === userId ? r.addressee_id : r.requester_id),
    }));
  },

  async sendFriendRequest(userId: string, friendCode: string): Promise<void> {
    const cleanCode = friendCode.trim().toUpperCase();
    if (!cleanCode) throw new Error('Entre un code ami valide (ex: LUCAS#1904).');

    const client = getClient();
    const { data: found, error: findErr } = await client.rpc('find_profile_by_friend_code', {
      p_code: cleanCode,
    });
    if (findErr) throw findErr;
    const target = Array.isArray(found) ? found[0] : found;
    if (!target) throw new Error(`Aucun joueur trouvé avec le code ${cleanCode}.`);
    if (target.id === userId) throw new Error('Tu ne peux pas t’ajouter toi-même.');

    const { error } = await client.from('friendships').insert({
      requester_id: userId,
      addressee_id: target.id,
      status: 'pending',
    });
    if (error) {
      if (error.code === '23505') throw new Error('Demande déjà existante avec ce joueur.');
      throw error;
    }
  },

  async sendFriendRequestById(userId: string, targetUserId: string): Promise<void> {
    if (userId === targetUserId) return;
    const client = getClient();
    const { error } = await client.from('friendships').insert({
      requester_id: userId,
      addressee_id: targetUserId,
      status: 'pending',
    });
    if (error && error.code !== '23505') throw error;
  },

  async respondFriendRequest(friendshipId: string, accept: boolean): Promise<void> {
    const client = getClient();
    if (accept) {
      const { error } = await client
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', friendshipId);
      if (error) throw error;
    } else {
      const { error } = await client.from('friendships').delete().eq('id', friendshipId);
      if (error) throw error;
    }
  },

  async removeFriendship(friendshipId: string): Promise<void> {
    return supabaseRepository.respondFriendRequest(friendshipId, false);
  },

  async getFriendProfileOverview(
    viewerUserId: string,
    friendUserId: string,
  ): Promise<FriendProfileOverview> {
    const isSelf = viewerUserId === friendUserId;
    const client = getClient();
    const { data, error } = await client.rpc('get_friend_profile_overview', {
      p_friend_id: friendUserId,
    });
    if (error) {
      if (error.message.toLowerCase().includes('non autorisé')) {
        throw new Error('Tu dois être ami avec ce joueur pour consulter son profil.');
      }
      if (error.message.toLowerCase().includes('introuvable')) {
        throw new Error('Profil introuvable.');
      }
      throw error;
    }

    const payload = data as RpcFriendProfilePayload | null;
    if (!payload?.profile) {
      throw new Error('Profil introuvable.');
    }

    const rawStats = payload.stats || {};
    const stats: FriendAggregatedStats = {
      totalSessions: Number(rawStats.total_sessions) || 0,
      completedSessions: Number(rawStats.completed_sessions) || 0,
      groupSessionsCount: Number(rawStats.group_sessions_count) || 0,
      totalHoursPlayed: Number(rawStats.total_hours_played) || 0,
      avgCompletionPct: Number(rawStats.avg_completion_pct) || 0,
      totalActions: Number(rawStats.total_actions) || 0,
      totalReps: Number(rawStats.total_reps) || 0,
      totalPhotos: Number(rawStats.total_photos) || 0,
      totalTimerSeconds: Number(rawStats.total_timer_seconds) || 0,
      perfectSessionsCount: Number(rawStats.perfect_sessions_count) || 0,
      mvpWinsCount: Number(rawStats.mvp_wins_count) || 0,
      totalsByUnit: Array.isArray(rawStats.totals_by_unit)
        ? rawStats.totals_by_unit.map((u) => ({
            unit: String(u.unit),
            total: Number(u.total) || 0,
          }))
        : [],
      totalsByExercise: Array.isArray(rawStats.totals_by_exercise)
        ? rawStats.totals_by_exercise.map((ex) => ({
            key: String(ex.key),
            exerciseId: typeof ex.exercise_id === 'string' ? ex.exercise_id : null,
            label: String(ex.label),
            kind: ex.kind === 'timer' ? 'timer' : 'counter',
            unit: String(ex.unit || (ex.kind === 'timer' ? 's' : 'reps')),
            total: Number(ex.total) || 0,
          }))
        : undefined,
    };

    const achievements = computeAchievementsFromAggregatedStats(stats);

    const sharedIds =
      !isSelf && Array.isArray(payload.shared_session_ids)
        ? payload.shared_session_ids.filter((id): id is string => typeof id === 'string')
        : [];

    let sharedBundles: SessionBundle[] = [];
    if (sharedIds.length > 0) {
      const [sessRes, partRes, chalRes, logRes] = await Promise.all([
        client
          .from('sessions')
          .select('*')
          .in('id', sharedIds)
          .order('created_at', { ascending: false }),
        client
          .from('session_participants')
          .select('*, profile:profiles(*)')
          .in('session_id', sharedIds),
        client
          .from('challenges')
          .select('*')
          .in('session_id', sharedIds)
          .order('sort_order', { ascending: true }),
        client.from('progress_logs').select('*').in('session_id', sharedIds).is('deleted_at', null),
      ]);

      if (!sessRes.error && !partRes.error && !chalRes.error && !logRes.error) {
        const sessions = (sessRes.data || []) as Session[];
        const participantsBySession = groupBySessionId(
          (partRes.data || []) as SessionParticipant[],
        );
        const challengesBySession = groupBySessionId(
          ((chalRes.data || []) as Challenge[]).map(normalizeChallengeRow),
        );
        const logsBySession = groupBySessionId((logRes.data || []) as ProgressLog[]);

        sharedBundles = sessions.map((session) => ({
          session,
          participants: participantsBySession.get(session.id) || [],
          challenges: challengesBySession.get(session.id) || [],
          logs: logsBySession.get(session.id) || [],
        }));
      }
    }

    const { headToHead, sharedSessions } = buildSharedSessionsOverview(
      viewerUserId,
      friendUserId,
      sharedBundles,
    );

    return {
      profile: {
        ...payload.profile,
        featured_highlights: sanitizeFeaturedHighlights(payload.profile.featured_highlights),
      },
      isSelf,
      friendshipSince: payload.friendship_since || null,
      stats,
      achievements,
      headToHead,
      sharedSessions,
    };
  },

  async getFriendsLeague(userId: string, period: LeaguePeriod): Promise<FriendsLeagueData> {
    const client = getClient();
    const { data, error } = await client.rpc('get_friends_league', {
      p_period: period,
    });

    if (error) {
      const errCode = (error as { code?: string }).code ?? '';
      const errMsg = (error.message || '').toLowerCase();
      const isMissingRpc =
        errCode === 'PGRST202' ||
        errCode === '42883' ||
        errMsg.includes('get_friends_league') ||
        errMsg.includes('could not find the function') ||
        errMsg.includes('does not exist');

      if (!isMissingRpc) {
        throw error;
      }

      // Fallback gracieux si la migration SQL get_friends_league n'est pas encore déployée :
      // calcule uniquement à partir des sessions accessibles à l'utilisateur courant.
      const [selfProfile, friendships, myBundles] = await Promise.all([
        supabaseRepository.getCurrentProfile(),
        supabaseRepository.listFriendships(userId),
        supabaseRepository.listMySessions(userId),
      ]);

      const profiles: Profile[] = [];
      if (selfProfile) {
        profiles.push(selfProfile);
      }
      for (const friendship of friendships) {
        if (friendship.status === 'accepted' && friendship.friend) {
          profiles.push({
            ...friendship.friend,
            featured_highlights: sanitizeFeaturedHighlights(friendship.friend.featured_highlights),
          });
        }
      }

      return computeFriendsLeague({
        viewerUserId: userId,
        profiles,
        bundles: myBundles,
        period,
      });
    }

    const payload = (data ?? {}) as RpcFriendsLeaguePayload;
    const generatedAt =
      typeof payload.generated_at === 'string' && !Number.isNaN(new Date(payload.generated_at).getTime())
        ? payload.generated_at
        : new Date().toISOString();
    const generatedDate = new Date(generatedAt);

    const rawMembers = Array.isArray(payload.members) ? payload.members : [];
    const members: LeagueMemberRow[] = rawMembers
      .filter((item): item is RpcLeagueMemberPayload => Boolean(item && item.profile?.id))
      .map((item) => ({
        profile: {
          ...item.profile,
          featured_highlights: sanitizeFeaturedHighlights(item.profile.featured_highlights),
        },
        isSelf: typeof item.is_self === 'boolean' ? item.is_self : item.profile.id === userId,
        totalSessions: Math.max(0, Math.round(Number(item.total_sessions) || 0)),
        completedSessions: Math.max(0, Math.round(Number(item.completed_sessions) || 0)),
        totalHoursPlayed: Math.max(0, Math.round((Number(item.total_hours_played) || 0) * 10) / 10),
        totalReps: Math.max(0, Math.round(Number(item.total_reps) || 0)),
        totalActions: Math.max(0, Math.round(Number(item.total_actions) || 0)),
        activeWeekStreak: Math.max(0, Math.round(Number(item.active_week_streak) || 0)),
        mvpWinsCount: Math.max(0, Math.round(Number(item.mvp_wins_count) || 0)),
        topExerciseLabel:
          typeof item.top_exercise_label === 'string' && item.top_exercise_label.trim().length > 0
            ? item.top_exercise_label.trim()
            : null,
      }));

    return {
      period,
      periodLabel: getLeaguePeriodLabel(period, generatedDate),
      generatedAt,
      members: sortLeagueMembers(members, 'hours'),
    };
  },

  // ======================== SESSIONS ========================
  async listMySessions(): Promise<SessionBundle[]> {
    const client = getClient();
    const { data: sessionsData, error: sErr } = await client
      .from('sessions')
      .select('*')
      .order('created_at', { ascending: false });
    if (sErr) throw sErr;

    const sessions = (sessionsData || []) as Session[];
    if (sessions.length === 0) return [];
    const sessionIds = sessions.map((s) => s.id);

    const [partRes, chalRes, logRes, reactRes] = await Promise.all([
      client
        .from('session_participants')
        .select('*, profile:profiles(*)')
        .in('session_id', sessionIds),
      client
        .from('challenges')
        .select('*')
        .in('session_id', sessionIds)
        .order('sort_order', { ascending: true }),
      client.from('progress_logs').select('*').in('session_id', sessionIds).is('deleted_at', null),
      client.from('progress_log_reactions').select('*').in('session_id', sessionIds),
    ]);

    if (partRes.error) throw partRes.error;
    if (chalRes.error) throw chalRes.error;
    if (logRes.error) throw logRes.error;

    const participantsBySession = groupBySessionId((partRes.data || []) as SessionParticipant[]);
    const challengesBySession = groupBySessionId(
      ((chalRes.data || []) as Challenge[]).map(normalizeChallengeRow),
    );
    const logsBySession = groupBySessionId(
      await resolvePhotoUrls((logRes.data || []) as ProgressLog[]),
    );
    const reactionsBySession = groupBySessionId(
      reactRes.error ? [] : ((reactRes.data || []) as ProgressLogReaction[]),
    );

    return sessions.map((session) => ({
      session,
      participants: participantsBySession.get(session.id) || [],
      challenges: challengesBySession.get(session.id) || [],
      logs: logsBySession.get(session.id) || [],
      reactions: reactionsBySession.get(session.id) || [],
    }));
  },

  async listSessionSummaries(): Promise<SessionSummary[]> {
    const client = getClient();
    const { data: sessionsData, error: sErr } = await client
      .from('sessions')
      .select('*')
      .order('created_at', { ascending: false });
    if (sErr) throw sErr;

    const sessions = (sessionsData || []) as Session[];
    if (sessions.length === 0) return [];
    const sessionIds = sessions.map((s) => s.id);

    const [partRes, chalRes, logRes] = await Promise.all([
      client
        .from('session_participants')
        .select('*, profile:profiles(*)')
        .in('session_id', sessionIds),
      client
        .from('challenges')
        .select('*')
        .in('session_id', sessionIds)
        .order('sort_order', { ascending: true }),
      client
        .from('progress_logs')
        .select('id, session_id, challenge_id, user_id, delta_value, slot_index, photo_path, created_at, deleted_at')
        .in('session_id', sessionIds)
        .is('deleted_at', null),
    ]);

    if (partRes.error) throw partRes.error;
    if (chalRes.error) throw chalRes.error;
    if (logRes.error) throw logRes.error;

    const participantsBySession = groupBySessionId((partRes.data || []) as SessionParticipant[]);
    const challengesBySession = groupBySessionId(
      ((chalRes.data || []) as Challenge[]).map(normalizeChallengeRow),
    );
    const logsBySession = groupBySessionId((logRes.data || []) as SessionSummaryLogRow[]);

    return sessions.map((session) =>
      buildSessionSummary({
        session,
        participants: participantsBySession.get(session.id) || [],
        challenges: challengesBySession.get(session.id) || [],
        logs: logsBySession.get(session.id) || [],
      }),
    );
  },

  async getSessionBundle(sessionId: string): Promise<SessionBundle | null> {
    const client = getClient();
    const [sessRes, partRes, chalRes, logRes, reactRes] = await Promise.all([
      client.from('sessions').select('*').eq('id', sessionId).single(),
      client
        .from('session_participants')
        .select('*, profile:profiles(*)')
        .eq('session_id', sessionId),
      client
        .from('challenges')
        .select('*')
        .eq('session_id', sessionId)
        .order('sort_order', { ascending: true }),
      client
        .from('progress_logs')
        .select('*')
        .eq('session_id', sessionId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
      client.from('progress_log_reactions').select('*').eq('session_id', sessionId),
    ]);

    if (sessRes.error || !sessRes.data) return null;
    const logs = await resolvePhotoUrls((logRes.data || []) as ProgressLog[]);
    const reactions = reactRes.error ? [] : ((reactRes.data || []) as ProgressLogReaction[]);

    return {
      session: sessRes.data as Session,
      participants: (partRes.data || []) as SessionParticipant[],
      challenges: ((chalRes.data || []) as Challenge[]).map(normalizeChallengeRow),
      logs,
      reactions,
    };
  },

  async createSession(hostId: string, input: CreateSessionInput): Promise<Session> {
    const inviteCode = generateInviteCode();
    const client = getClient();
    const rankingRule = resolveSessionRankingRule(input.mode, input.ranking_rule);
    const baseRow = {
      host_id: hostId, title: input.title.trim(), description: input.description?.trim() || null,
      mode: input.mode, status: 'waiting' as const, duration_seconds: input.duration_seconds,
      invite_code: inviteCode, is_template: Boolean(input.is_template),
    };

    let { data: sessionData, error: sErr } = await client
      .from('sessions').insert({ ...baseRow, ranking_rule: rankingRule }).select().single();
    if (sErr && rankingRule === 'points' && isRankingRuleSchemaError(sErr)) {
      ({ data: sessionData, error: sErr } = await client.from('sessions').insert(baseRow).select().single());
    }
    if (sErr) throw formatSessionWriteError(sErr);
    const session = sessionData as Session;

    const memberIds = Array.from(new Set([hostId, ...input.invited_friend_ids]));
    const participantRows = memberIds.map((memberId) => ({
      session_id: session.id,
      user_id: memberId,
      team_name:
        input.mode === 'competitive_teams'
          ? input.team_assignments?.[memberId] || 'Équipe A'
          : null,
      role: memberId === hostId ? 'host' : 'member',
    }));
    const { error: pErr } = await client.from('session_participants').insert(participantRows);
    if (pErr) throw pErr;

    if (input.challenges.length > 0) {
      const challengeRows = input.challenges.map((c, idx) => {
        const cleanTitle = c.title.trim();
        return {
          session_id: session.id,
          exercise_id: resolveDraftExerciseId(c, cleanTitle, c.unit),
          title: cleanTitle,
          category: c.category,
          scope: c.scope,
          type: c.type,
          target_value: c.target_value,
          unit: c.unit,
          quick_steps: c.quick_steps,
          points: c.points,
          interval_minutes: c.interval_minutes,
          sort_order: idx,
        };
      });
      const { error: cErr } = await client.from('challenges').insert(challengeRows);
      if (cErr) throw cErr;
    }

    return session;
  },

  async setSessionTemplate(sessionId: string, isTemplate: boolean): Promise<void> {
    const client = getClient();
    const { error } = await client
      .from('sessions')
      .update({ is_template: isTemplate })
      .eq('id', sessionId);
    if (error) throw error;
  },

  async listMyTemplates(userId: string): Promise<SessionBundle[]> {
    const client = getClient();
    const { data: sessionsData, error: sErr } = await client
      .from('sessions')
      .select('*')
      .eq('host_id', userId)
      .eq('is_template', true)
      .order('created_at', { ascending: false });
    if (sErr) throw sErr;

    const sessions = (sessionsData || []) as Session[];
    if (sessions.length === 0) return [];
    const sessionIds = sessions.map((s) => s.id);

    const [partRes, chalRes] = await Promise.all([
      client
        .from('session_participants')
        .select('*, profile:profiles(*)')
        .in('session_id', sessionIds),
      client
        .from('challenges')
        .select('*')
        .in('session_id', sessionIds)
        .order('sort_order', { ascending: true }),
    ]);

    if (partRes.error) throw partRes.error;
    if (chalRes.error) throw chalRes.error;

    const participantsBySession = groupBySessionId((partRes.data || []) as SessionParticipant[]);
    const challengesBySession = groupBySessionId(
      ((chalRes.data || []) as Challenge[]).map(normalizeChallengeRow),
    );

    return sessions.map((session) => ({
      session,
      participants: participantsBySession.get(session.id) || [],
      challenges: challengesBySession.get(session.id) || [],
      logs: [],
    }));
  },

  async duplicateSession(
    sourceSessionId: string,
    hostId: string,
    options?: DuplicateSessionOptions,
  ): Promise<Session> {
    const source = await supabaseRepository.getSessionBundle(sourceSessionId);
    if (!source) {
      throw new Error('Session source introuvable.');
    }
    const input = buildDuplicateSessionInput(source, hostId, options);
    return supabaseRepository.createSession(hostId, input);
  },

  async joinSessionByCode(
    _userId: string,
    inviteCode: string,
    teamName?: string,
  ): Promise<string> {
    void _userId;
    const cleanCode = parseInviteCode(inviteCode);
    if (!cleanCode) throw new Error('Saisis un code d’invitation.');

    const client = getClient();
    const { data, error } = await client.rpc('join_session_by_code', {
      p_invite_code: cleanCode,
      p_team_name: teamName || null,
    });
    if (error) throw error;
    return String(data);
  },

  async updateSessionStatus(session: Session, action: SessionStatusAction): Promise<void> {
    const patch = buildSessionStatusPatch(session, action);
    const client = getClient();
    const { error } = await client.from('sessions').update(patch).eq('id', session.id);
    if (error) throw error;
  },

  async autoCompleteSession(
    sessionId: string,
  ): Promise<{ session: Session; transitioned: boolean }> {
    const client = getClient();
    const { data, error } = await client.rpc('auto_complete_session', {
      p_session_id: sessionId,
    });

    if (!error && data && typeof data === 'object' && 'session' in data) {
      const payload = data as { session: Session; transitioned?: boolean };
      return {
        session: payload.session,
        transitioned: Boolean(payload.transitioned),
      };
    }

    // Fallback si la RPC n'est pas encore migrée sur une ancienne instance Supabase
    const isMissingRpc =
      error &&
      (error.code === 'PGRST202' ||
        error.code === '42883' ||
        error.message?.toLowerCase().includes('auto_complete_session'));

    if (isMissingRpc) {
      const { data: currentData, error: fetchErr } = await client
        .from('sessions')
        .select('*')
        .eq('id', sessionId)
        .single();
      if (fetchErr || !currentData) {
        throw fetchErr || new Error('Session introuvable.');
      }
      const currentSession = currentData as Session;
      if (currentSession.status !== 'active') {
        return { session: currentSession, transitioned: false };
      }

      const nowIso = new Date().toISOString();
      const patch = {
        status: 'completed' as const,
        ended_at: nowIso,
        elapsed_seconds_before_pause: getSessionElapsedSeconds(currentSession),
        started_at: null,
        paused_at: null,
      };
      const { data: updatedData, error: updErr } = await client
        .from('sessions')
        .update(patch)
        .eq('id', sessionId)
        .eq('status', 'active')
        .select('*')
        .maybeSingle();

      if (!updErr && updatedData) {
        return { session: updatedData as Session, transitioned: true };
      }

      const { data: latestData } = await client
        .from('sessions')
        .select('*')
        .eq('id', sessionId)
        .single();
      if (latestData) {
        return { session: latestData as Session, transitioned: false };
      }
    }

    if (error) throw error;
    throw new Error('Réponse inattendue lors de la clôture automatique de la session.');
  },

  async addChallengeToSession(
    sessionId: string,
    draft: CreateChallengeDraft,
    sortOrder: number,
  ): Promise<void> {
    const clean = sanitizeChallengeDraft(draft);
    const client = getClient();
    const { error } = await client.from('challenges').insert({
      session_id: sessionId,
      ...clean,
      sort_order: sortOrder,
    });
    if (error) throw error;
  },

  async updateChallenge(challengeId: string, draft: CreateChallengeDraft): Promise<void> {
    const patch = sanitizeChallengeDraft(draft);
    const client = getClient();
    const { error } = await client
      .from('challenges')
      .update(patch)
      .eq('id', challengeId)
      .select('id')
      .single();
    if (error) throw error;
  },

  async deleteChallenge(challengeId: string): Promise<void> {
    const client = getClient();
    const { error } = await client.from('challenges').delete().eq('id', challengeId);
    if (error) throw error;
  },

  async reorderChallenges(sessionId: string, orderedChallengeIds: string[]): Promise<void> {
    const client = getClient();
    const updates = orderedChallengeIds.map((cid, idx) =>
      client
        .from('challenges')
        .update({ sort_order: idx })
        .eq('id', cid)
        .eq('session_id', sessionId),
    );
    const results = await Promise.all(updates);
    const failed = results.find((r) => r.error);
    if (failed?.error) throw failed.error;
  },

  async addParticipantToSession(
    sessionId: string,
    userId: string,
    teamName?: string | null,
  ): Promise<void> {
    const client = getClient();
    const { error } = await client.from('session_participants').insert({
      session_id: sessionId,
      user_id: userId,
      team_name: teamName?.trim() || null,
      role: 'member',
    });
    if (error && error.code !== '23505') throw error;
  },

  async updateParticipantTeam(participantId: string, teamName: string | null): Promise<void> {
    const clean = teamName?.trim() || null;
    const client = getClient();
    const { error } = await client
      .from('session_participants')
      .update({ team_name: clean })
      .eq('id', participantId);
    if (error) throw error;
  },

  async removeParticipantFromSession(participantId: string): Promise<void> {
    const client = getClient();
    const { error } = await client.from('session_participants').delete().eq('id', participantId);
    if (error) throw error;
  },

  async updateSessionMode(
    sessionId: string,
    mode: SessionMode,
    rankingRule?: SessionRankingRule,
  ): Promise<void> {
    const client = getClient();
    const { data: current } = await client
      .from('sessions')
      .select('duration_seconds')
      .eq('id', sessionId)
      .maybeSingle();
    const patch = buildSessionModePatch(
      mode,
      rankingRule,
      typeof current?.duration_seconds === 'number' ? current.duration_seconds : undefined,
    );
    const { error } = await client.from('sessions').update(patch).eq('id', sessionId);
    if (error) throw formatSessionWriteError(error);

    const { data: parts, error: pErr } = await client
      .from('session_participants')
      .select('id, team_name')
      .eq('session_id', sessionId);
    if (pErr) throw pErr;

    if (parts && parts.length > 0) {
      const updates = parts.map((p, idx) => {
        const nextTeam =
          mode === 'competitive_teams'
            ? p.team_name || (idx % 2 === 0 ? 'Équipe A' : 'Équipe B')
            : null;
        return client.from('session_participants').update({ team_name: nextTeam }).eq('id', p.id);
      });
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
    }
  },

  async updateSessionDetails(session: Session, updates: SessionDetailsUpdate): Promise<void> {
    const patch = buildSessionDetailsPatch(session, updates);
    const client = getClient();
    const { error } = await client.from('sessions').update(patch).eq('id', session.id);
    if (error) throw error;
  },

  async deleteSession(sessionId: string): Promise<void> {
    const client = getClient();
    const { error } = await client.from('sessions').delete().eq('id', sessionId);
    if (error) throw error;
  },

  // ======================== PROGRESS LOGS & PHOTOS ========================
  async addProgressLog(params: AddProgressLogParams): Promise<ProgressLog> {
    const client = getClient();
    const { data: sessRow, error: sessErr } = await client
      .from('sessions')
      .select('status')
      .eq('id', params.sessionId)
      .single();
    if (sessErr || !sessRow || !canLogProgressForSession(sessRow as Pick<Session, 'status'>)) {
      throw new Error('La session doit être lancée pour enregistrer une progression.');
    }

    let photoPath: string | null = null;
    if (params.compressedPhoto) {
      const ext = params.compressedPhoto.mimeType === 'image/webp' ? 'webp' : 'jpg';
      const storagePath = `${params.sessionId}/${params.userId}/${uid()}.${ext}`;
      const { error: uploadErr } = await client.storage
        .from('challenge-photos')
        .upload(storagePath, params.compressedPhoto.blob, {
          contentType: params.compressedPhoto.mimeType,
          upsert: false,
        });
      if (uploadErr) throw uploadErr;
      photoPath = storagePath;
    }

    const insertPayload: Record<string, unknown> = {
      session_id: params.sessionId,
      challenge_id: params.challengeId,
      user_id: params.userId,
      delta_value: params.deltaValue,
      slot_index: params.slotIndex ?? null,
      note: params.note?.trim() || null,
      photo_path: photoPath,
    };
    if (typeof params.sessionElapsedSeconds === 'number' && Number.isFinite(params.sessionElapsedSeconds)) {
      insertPayload.session_elapsed_seconds = Math.max(0, Math.floor(params.sessionElapsedSeconds));
    }
    const { data, error } = await client
      .from('progress_logs')
      .insert(insertPayload)
      .select()
      .single();
    if (error) throw error;
    const [resolved] = await resolvePhotoUrls([data as ProgressLog]);
    return resolved;
  },

  async undoProgressLog(logId: string): Promise<void> {
    const deletedAt = new Date().toISOString();
    const client = getClient();
    const { error } = await client
      .from('progress_logs')
      .update({ deleted_at: deletedAt })
      .eq('id', logId);
    if (error) throw error;
  },

  async toggleLogReaction(params: ToggleLogReactionParams): Promise<'added' | 'removed'> {
    const client = getClient();
    const { data: existing, error: findErr } = await client
      .from('progress_log_reactions')
      .select('id')
      .eq('log_id', params.logId)
      .eq('user_id', params.userId)
      .eq('emoji', params.emoji)
      .maybeSingle();
    if (findErr) throw findErr;

    if (existing?.id) {
      const { error: delErr } = await client
        .from('progress_log_reactions')
        .delete()
        .eq('id', existing.id);
      if (delErr) throw delErr;
      return 'removed';
    }

    const { error: insErr } = await client.from('progress_log_reactions').insert({
      session_id: params.sessionId,
      log_id: params.logId,
      user_id: params.userId,
      emoji: params.emoji,
    });
    if (insErr && insErr.code !== '23505') throw insErr;
    return 'added';
  },

  // ======================== REALTIME ========================
  subscribeSession(sessionId: string, onChange: () => void): () => void {
    const client = getClient();
    const controller = createSessionResyncController(onChange);
    let hasSubscribedOnce = false;

    const channel = client
      .channel(`session-live-${sessionId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` },
        controller.schedule,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'session_participants',
          filter: `session_id=eq.${sessionId}`,
        },
        controller.schedule,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'challenges',
          filter: `session_id=eq.${sessionId}`,
        },
        controller.schedule,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'progress_logs',
          filter: `session_id=eq.${sessionId}`,
        },
        controller.schedule,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'progress_log_reactions',
          filter: `session_id=eq.${sessionId}`,
        },
        controller.schedule,
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (hasSubscribedOnce) {
            controller.schedule();
          } else {
            hasSubscribedOnce = true;
          }
        }
      });

    return () => {
      controller.dispose();
      void client.removeChannel(channel);
    };
  },

  // ======================== EXERCISES CATALOG ========================
  async getExercises(): Promise<ExerciseDefinition[]> {
    const client = getClient();
    const { data, error } = await client
      .from('exercises')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error || !data || data.length === 0) {
      return cloneCanonicalExercises();
    }

    return (data as ExerciseDefinition[]).map((ex) => ({
      ...ex,
      default_quick_steps: Array.isArray(ex.default_quick_steps)
        ? ex.default_quick_steps.map(Number).filter((n) => Number.isFinite(n) && n > 0)
        : [5, 10, 20],
      aliases: Array.isArray(ex.aliases) ? ex.aliases : [],
    }));
  },
};
