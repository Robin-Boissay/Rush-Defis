import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { generateInviteCode } from '../lib/format';
import { parseInviteCode } from '../lib/inviteCode';
import { canLogProgressForSession, getSessionElapsedSeconds } from '../lib/stats';
import { computeCareerAchievements } from '../lib/achievements';
import {
  buildSharedSessionsOverview,
  computeAchievementsFromAggregatedStats,
  computeFriendAggregatedStats,
  sanitizeFeaturedHighlights,
} from '../lib/profileHighlights';
import { buildDuplicateSessionInput, type DuplicateSessionOptions } from '../lib/templates';
import { CANONICAL_EXERCISES, resolveCanonicalExercise } from '../lib/exercises';
import type { CompressedImage } from '../lib/imageCompression';
import type {
  Challenge,
  CreateChallengeDraft,
  CreateSessionInput,
  ExerciseDefinition,
  FeaturedHighlight,
  FriendAggregatedStats,
  FriendProfileOverview,
  Friendship,
  Profile,
  ProgressLog,
  ProgressLogReaction,
  ReactionEmoji,
  Session,
  SessionBundle,
  SessionMode,
  SessionParticipant,
} from '../types';
import { loadDemoDb, saveDemoDb } from './demoStore';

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

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function cloneCanonicalExercises(): ExerciseDefinition[] {
  return CANONICAL_EXERCISES.map((ex) => ({
    ...ex,
    default_quick_steps: [...ex.default_quick_steps],
    aliases: [...ex.aliases],
  }));
}

function normalizeChallengeRow(challenge: Challenge): Challenge {
  return {
    ...challenge,
    exercise_id: challenge.exercise_id ?? null,
  };
}

function resolveDraftExerciseId(
  draft: CreateChallengeDraft,
  cleanTitle: string,
  cleanUnit: string,
): string | null {
  if (draft.category !== 'sport' || (draft.type !== 'counter' && draft.type !== 'timer')) {
    return null;
  }
  const explicit = draft.exercise_id?.trim();
  if (explicit) return explicit;
  return (
    resolveCanonicalExercise({
      title: cleanTitle,
      unit: cleanUnit,
      category: draft.category,
      type: draft.type,
    })?.id ?? null
  );
}

function sanitizeChallengeDraft(draft: CreateChallengeDraft) {
  const title = draft.title.trim();
  if (!title) {
    throw new Error('Indique un titre pour ce défi.');
  }
  const targetValue = draft.type === 'boolean' ? 1 : Number(draft.target_value);
  if (!Number.isFinite(targetValue) || targetValue <= 0) {
    throw new Error('L’objectif du défi doit être supérieur à 0.');
  }
  const rawSteps = Array.isArray(draft.quick_steps)
    ? Array.from(new Set(draft.quick_steps.map(Number).filter((n) => Number.isFinite(n) && n > 0)))
    : [];
  const quickSteps =
    draft.type === 'counter'
      ? rawSteps.length > 0
        ? rawSteps
        : [1, 5, 10, 25]
      : draft.type === 'timer'
        ? rawSteps.length > 0
          ? rawSteps
          : [30, 60, 120]
        : [1];
  const points = Math.max(0, Math.round(Number(draft.points) || 100));
  const intervalMinutes =
    draft.type === 'photo_periodic'
      ? Math.max(5, Math.round(Number(draft.interval_minutes) || 60))
      : null;
  const unit =
    draft.type === 'boolean'
      ? ''
      : draft.type === 'timer'
        ? 'min'
        : draft.type === 'photo_periodic'
          ? 'photos'
          : draft.unit.trim();

  return {
    exercise_id: resolveDraftExerciseId(draft, title, unit),
    title,
    category: draft.category,
    scope: draft.scope,
    type: draft.type,
    target_value: targetValue,
    unit,
    quick_steps: quickSteps,
    points,
    interval_minutes: intervalMinutes,
  };
}

const SIGNED_PHOTO_TTL_SECONDS = 86400; // 24 heures (marathons longue durée)

function isStoragePhotoPath(photoPath: string | null | undefined): photoPath is string {
  if (!photoPath) return false;
  const trimmed = photoPath.trim();
  if (!trimmed) return false;
  return (
    !trimmed.startsWith('data:') &&
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('blob:')
  );
}

async function resolvePhotoUrls(logs: ProgressLog[]): Promise<ProgressLog[]> {
  if (!isSupabaseConfigured || !supabase) {
    return logs.map((l) => ({ ...l, photo_url: l.photo_path || null }));
  }

  const withPhotos = logs.filter((l) => isStoragePhotoPath(l.photo_path));
  if (withPhotos.length === 0) {
    return logs.map((l) => ({ ...l, photo_url: l.photo_path || null }));
  }

  const paths = Array.from(new Set(withPhotos.map((l) => l.photo_path!)));
  const { data } = await supabase.storage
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

export const dataService = {
  isDemoMode: !isSupabaseConfigured,

  async refreshSignedPhotoUrl(photoPath: string): Promise<string | null> {
    const trimmed = photoPath.trim();
    if (!trimmed) return null;

    if (!isSupabaseConfigured || !supabase) {
      return photoPath;
    }

    if (!isStoragePhotoPath(trimmed)) {
      return null;
    }

    const { data, error } = await supabase.storage
      .from('challenge-photos')
      .createSignedUrl(trimmed, SIGNED_PHOTO_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      return null;
    }

    return data.signedUrl;
  },

  // ======================== AUTH & PROFILE ========================
  async getCurrentProfile(): Promise<Profile | null> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      if (!db.signedInUserId) return null;
      return db.profiles.find((p) => p.id === db.signedInUserId) || null;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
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
        'Joueur';
      const fallbackCode = `RUSH#${Math.floor(1000 + Math.random() * 9000)}`;
      const { data: inserted } = await supabase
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
      featured_highlights: sanitizeFeaturedHighlights(row.featured_highlights),
    };
  },

  async signInWithGoogle(): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      db.signedInUserId = 'demo-user-me';
      saveDemoDb(db);
      return;
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (error) throw error;
  },

  async signOut(): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      db.signedInUserId = null;
      saveDemoDb(db);
      return;
    }
    await supabase.auth.signOut();
  },

  async updateProfile(userId: string, displayName: string): Promise<Profile> {
    const trimmed = displayName.trim();
    if (!trimmed) throw new Error('Le pseudo ne peut pas être vide.');

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.profiles.find((p) => p.id === userId);
      if (!target) throw new Error('Profil introuvable.');
      target.display_name = trimmed;
      saveDemoDb(db);
      return target;
    }

    const { data, error } = await supabase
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

  async updateFeaturedHighlights(
    userId: string,
    highlights: FeaturedHighlight[],
  ): Promise<Profile> {
    const clean = sanitizeFeaturedHighlights(highlights);

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.profiles.find((p) => p.id === userId);
      if (!target) throw new Error('Profil introuvable.');
      target.featured_highlights = clean;
      saveDemoDb(db);
      return { ...target, featured_highlights: clean };
    }

    const { data, error } = await supabase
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
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
      return db.friendships
        .filter((f) => f.requester_id === userId || f.addressee_id === userId)
        .map((f) => {
          const otherId = f.requester_id === userId ? f.addressee_id : f.requester_id;
          return { ...f, friend: profileMap.get(otherId) };
        });
    }

    const { data, error } = await supabase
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

    const { data: profiles } = await supabase.from('profiles').select('*').in('id', otherIds);
    const profileMap = new Map(((profiles || []) as Profile[]).map((p) => [p.id, p]));

    return rows.map((r) => ({
      ...r,
      friend: profileMap.get(r.requester_id === userId ? r.addressee_id : r.requester_id),
    }));
  },

  async sendFriendRequest(userId: string, friendCode: string): Promise<void> {
    const cleanCode = friendCode.trim().toUpperCase();
    if (!cleanCode) throw new Error('Entre un code ami valide (ex: LUCAS#1904).');

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.profiles.find((p) => p.friend_code.toUpperCase() === cleanCode);
      if (!target) throw new Error(`Aucun joueur trouvé avec le code ${cleanCode}.`);
      if (target.id === userId) throw new Error('Tu ne peux pas t’ajouter toi-même.');
      const existing = db.friendships.find(
        (f) =>
          (f.requester_id === userId && f.addressee_id === target.id) ||
          (f.requester_id === target.id && f.addressee_id === userId),
      );
      if (existing) throw new Error('Cet ami est déjà dans ta liste ou en attente.');
      db.friendships.unshift({
        id: uid(),
        requester_id: userId,
        addressee_id: target.id,
        status: 'accepted', // En démo, acceptation directe pour fluidité
        created_at: new Date().toISOString(),
      });
      saveDemoDb(db);
      return;
    }

    const { data: found, error: findErr } = await supabase.rpc('find_profile_by_friend_code', {
      p_code: cleanCode,
    });
    if (findErr) throw findErr;
    const target = Array.isArray(found) ? found[0] : found;
    if (!target) throw new Error(`Aucun joueur trouvé avec le code ${cleanCode}.`);
    if (target.id === userId) throw new Error('Tu ne peux pas t’ajouter toi-même.');

    const { error } = await supabase.from('friendships').insert({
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
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const existing = db.friendships.find(
        (f) =>
          (f.requester_id === userId && f.addressee_id === targetUserId) ||
          (f.requester_id === targetUserId && f.addressee_id === userId),
      );
      if (existing) return;
      db.friendships.unshift({
        id: uid(),
        requester_id: userId,
        addressee_id: targetUserId,
        status: 'accepted',
        created_at: new Date().toISOString(),
      });
      saveDemoDb(db);
      return;
    }
    const { error } = await supabase.from('friendships').insert({
      requester_id: userId,
      addressee_id: targetUserId,
      status: 'pending',
    });
    if (error && error.code !== '23505') throw error;
  },

  async respondFriendRequest(friendshipId: string, accept: boolean): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      if (accept) {
        const f = db.friendships.find((x) => x.id === friendshipId);
        if (f) f.status = 'accepted';
      } else {
        db.friendships = db.friendships.filter((x) => x.id !== friendshipId);
      }
      saveDemoDb(db);
      return;
    }

    if (accept) {
      const { error } = await supabase
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', friendshipId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
      if (error) throw error;
    }
  },

  async removeFriendship(friendshipId: string): Promise<void> {
    return this.respondFriendRequest(friendshipId, false);
  },

  async getFriendProfileOverview(
    viewerUserId: string,
    friendUserId: string,
  ): Promise<FriendProfileOverview> {
    const isSelf = viewerUserId === friendUserId;

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
      const targetProfile = profileMap.get(friendUserId);
      if (!targetProfile) {
        throw new Error('Profil introuvable.');
      }

      let friendshipSince: string | null = null;
      if (!isSelf) {
        const friendship = db.friendships.find(
          (f) =>
            f.status === 'accepted' &&
            ((f.requester_id === viewerUserId && f.addressee_id === friendUserId) ||
              (f.requester_id === friendUserId && f.addressee_id === viewerUserId)),
        );
        if (!friendship) {
          throw new Error('Tu dois être ami avec ce joueur pour consulter son profil.');
        }
        friendshipSince = friendship.created_at;
      }

      const friendSessionIds = new Set(
        db.participants.filter((p) => p.user_id === friendUserId).map((p) => p.session_id),
      );
      const friendSessions = db.sessions
        .filter((s) => friendSessionIds.has(s.id) || s.host_id === friendUserId)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      const friendBundles: SessionBundle[] = friendSessions.map((session) => ({
        session,
        participants: db.participants
          .filter((p) => p.session_id === session.id)
          .map((p) => ({ ...p, profile: profileMap.get(p.user_id) })),
        challenges: db.challenges
          .filter((c) => c.session_id === session.id)
          .sort((a, b) => a.sort_order - b.sort_order),
        logs: db.logs
          .filter((l) => l.session_id === session.id)
          .map((l) => ({ ...l, photo_url: l.photo_path || null })),
        reactions: (db.reactions || []).filter((r) => r.session_id === session.id),
      }));

      const stats = computeFriendAggregatedStats(friendUserId, friendBundles);
      const achievements = computeCareerAchievements(friendUserId, friendBundles);

      const sharedBundles = isSelf
        ? []
        : friendBundles.filter(
            (b) =>
              b.session.host_id === viewerUserId ||
              b.participants.some((p) => p.user_id === viewerUserId),
          );
      const { headToHead, sharedSessions } = buildSharedSessionsOverview(
        viewerUserId,
        friendUserId,
        sharedBundles,
      );

      return {
        profile: {
          ...targetProfile,
          featured_highlights: sanitizeFeaturedHighlights(targetProfile.featured_highlights),
        },
        isSelf,
        friendshipSince,
        stats,
        achievements,
        headToHead,
        sharedSessions,
      };
    }

    const { data, error } = await supabase.rpc('get_friend_profile_overview', {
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

    const sharedIds = !isSelf && Array.isArray(payload.shared_session_ids)
      ? payload.shared_session_ids.filter((id): id is string => typeof id === 'string')
      : [];

    let sharedBundles: SessionBundle[] = [];
    if (sharedIds.length > 0) {
      const [sessRes, partRes, chalRes, logRes] = await Promise.all([
        supabase
          .from('sessions')
          .select('*')
          .in('id', sharedIds)
          .order('created_at', { ascending: false }),
        supabase
          .from('session_participants')
          .select('*, profile:profiles(*)')
          .in('session_id', sharedIds),
        supabase
          .from('challenges')
          .select('*')
          .in('session_id', sharedIds)
          .order('sort_order', { ascending: true }),
        supabase
          .from('progress_logs')
          .select('*')
          .in('session_id', sharedIds)
          .is('deleted_at', null),
      ]);

      if (!sessRes.error && !partRes.error && !chalRes.error && !logRes.error) {
        const sessions = (sessRes.data || []) as Session[];
        const allParticipants = (partRes.data || []) as SessionParticipant[];
        const allChallenges = (chalRes.data || []) as Challenge[];
        const allLogs = (logRes.data || []) as ProgressLog[];

        sharedBundles = sessions.map((session) => ({
          session,
          participants: allParticipants.filter((p) => p.session_id === session.id),
          challenges: allChallenges.filter((c) => c.session_id === session.id),
          logs: allLogs.filter((l) => l.session_id === session.id),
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

  // ======================== SESSIONS ========================
  async listMySessions(userId: string): Promise<SessionBundle[]> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
      const mySessionIds = new Set(
        db.participants.filter((p) => p.user_id === userId).map((p) => p.session_id),
      );
      const sessions = db.sessions
        .filter((s) => mySessionIds.has(s.id) || s.host_id === userId)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      return sessions.map((session) => ({
        session,
        participants: db.participants
          .filter((p) => p.session_id === session.id)
          .map((p) => ({ ...p, profile: profileMap.get(p.user_id) })),
        challenges: db.challenges
          .filter((c) => c.session_id === session.id)
          .sort((a, b) => a.sort_order - b.sort_order),
        logs: db.logs
          .filter((l) => l.session_id === session.id)
          .map((l) => ({ ...l, photo_url: l.photo_path || null })),
        reactions: (db.reactions || []).filter((r) => r.session_id === session.id),
      }));
    }

    const { data: sessionsData, error: sErr } = await supabase
      .from('sessions')
      .select('*')
      .order('created_at', { ascending: false });
    if (sErr) throw sErr;

    const sessions = (sessionsData || []) as Session[];
    if (sessions.length === 0) return [];
    const sessionIds = sessions.map((s) => s.id);

    const [partRes, chalRes, logRes, reactRes] = await Promise.all([
      supabase.from('session_participants').select('*, profile:profiles(*)').in('session_id', sessionIds),
      supabase.from('challenges').select('*').in('session_id', sessionIds).order('sort_order', { ascending: true }),
      supabase.from('progress_logs').select('*').in('session_id', sessionIds).is('deleted_at', null),
      supabase.from('progress_log_reactions').select('*').in('session_id', sessionIds),
    ]);

    if (partRes.error) throw partRes.error;
    if (chalRes.error) throw chalRes.error;
    if (logRes.error) throw logRes.error;

    const allParticipants = (partRes.data || []) as SessionParticipant[];
    const allChallenges = ((chalRes.data || []) as Challenge[]).map(normalizeChallengeRow);
    const allLogs = await resolvePhotoUrls((logRes.data || []) as ProgressLog[]);
    const allReactions = reactRes.error ? [] : ((reactRes.data || []) as ProgressLogReaction[]);

    return sessions.map((session) => ({
      session,
      participants: allParticipants.filter((p) => p.session_id === session.id),
      challenges: allChallenges.filter((c) => c.session_id === session.id),
      logs: allLogs.filter((l) => l.session_id === session.id),
      reactions: allReactions.filter((r) => r.session_id === session.id),
    }));
  },

  async getSessionBundle(sessionId: string): Promise<SessionBundle | null> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const session = db.sessions.find((s) => s.id === sessionId);
      if (!session) return null;
      const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
      return {
        session,
        participants: db.participants
          .filter((p) => p.session_id === sessionId)
          .map((p) => ({ ...p, profile: profileMap.get(p.user_id) })),
        challenges: db.challenges
          .filter((c) => c.session_id === sessionId)
          .sort((a, b) => a.sort_order - b.sort_order),
        logs: db.logs
          .filter((l) => l.session_id === sessionId)
          .map((l) => ({ ...l, photo_url: l.photo_path || null })),
        reactions: (db.reactions || []).filter((r) => r.session_id === sessionId),
      };
    }

    const [sessRes, partRes, chalRes, logRes, reactRes] = await Promise.all([
      supabase.from('sessions').select('*').eq('id', sessionId).single(),
      supabase.from('session_participants').select('*, profile:profiles(*)').eq('session_id', sessionId),
      supabase.from('challenges').select('*').eq('session_id', sessionId).order('sort_order', { ascending: true }),
      supabase
        .from('progress_logs')
        .select('*')
        .eq('session_id', sessionId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
      supabase.from('progress_log_reactions').select('*').eq('session_id', sessionId),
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
    const nowIso = new Date().toISOString();

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const session: Session = {
        id: uid(),
        host_id: hostId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        mode: input.mode,
        status: 'waiting',
        duration_seconds: input.duration_seconds,
        started_at: null,
        paused_at: null,
        ended_at: null,
        elapsed_seconds_before_pause: 0,
        invite_code: inviteCode,
        is_template: Boolean(input.is_template),
        created_at: nowIso,
      };
      db.sessions.unshift(session);

      const memberIds = Array.from(new Set([hostId, ...input.invited_friend_ids]));
      for (const memberId of memberIds) {
        db.participants.push({
          id: uid(),
          session_id: session.id,
          user_id: memberId,
          team_name:
            input.mode === 'competitive_teams'
              ? input.team_assignments?.[memberId] || 'Équipe A'
              : null,
          role: memberId === hostId ? 'host' : 'member',
          joined_at: nowIso,
        });
      }

      input.challenges.forEach((c, idx) => {
        const cleanTitle = c.title.trim();
        db.challenges.push({
          id: uid(),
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
          created_at: nowIso,
        });
      });

      saveDemoDb(db);
      return session;
    }

    const { data: sessionData, error: sErr } = await supabase
      .from('sessions')
      .insert({
        host_id: hostId,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        mode: input.mode,
        status: 'waiting',
        duration_seconds: input.duration_seconds,
        invite_code: inviteCode,
        is_template: Boolean(input.is_template),
      })
      .select()
      .single();
    if (sErr) throw sErr;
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
    const { error: pErr } = await supabase.from('session_participants').insert(participantRows);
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
      const { error: cErr } = await supabase.from('challenges').insert(challengeRows);
      if (cErr) throw cErr;
    }

    return session;
  },

  async setSessionTemplate(sessionId: string, isTemplate: boolean): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.sessions.find((s) => s.id === sessionId);
      if (target) {
        target.is_template = isTemplate;
        saveDemoDb(db);
      }
      return;
    }

    const { error } = await supabase
      .from('sessions')
      .update({ is_template: isTemplate })
      .eq('id', sessionId);
    if (error) throw error;
  },

  async listMyTemplates(userId: string): Promise<SessionBundle[]> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
      const sessions = db.sessions
        .filter((s) => s.host_id === userId && Boolean(s.is_template))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      return sessions.map((session) => ({
        session,
        participants: db.participants
          .filter((p) => p.session_id === session.id)
          .map((p) => ({ ...p, profile: profileMap.get(p.user_id) })),
        challenges: db.challenges
          .filter((c) => c.session_id === session.id)
          .sort((a, b) => a.sort_order - b.sort_order),
        logs: [],
      }));
    }

    const { data: sessionsData, error: sErr } = await supabase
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
      supabase
        .from('session_participants')
        .select('*, profile:profiles(*)')
        .in('session_id', sessionIds),
      supabase
        .from('challenges')
        .select('*')
        .in('session_id', sessionIds)
        .order('sort_order', { ascending: true }),
    ]);

    if (partRes.error) throw partRes.error;
    if (chalRes.error) throw chalRes.error;

    const allParticipants = (partRes.data || []) as SessionParticipant[];
    const allChallenges = ((chalRes.data || []) as Challenge[]).map(normalizeChallengeRow);

    return sessions.map((session) => ({
      session,
      participants: allParticipants.filter((p) => p.session_id === session.id),
      challenges: allChallenges.filter((c) => c.session_id === session.id),
      logs: [],
    }));
  },

  async duplicateSession(
    sourceSessionId: string,
    hostId: string,
    options?: DuplicateSessionOptions,
  ): Promise<Session> {
    const source = await this.getSessionBundle(sourceSessionId);
    if (!source) {
      throw new Error('Session source introuvable.');
    }
    const input = buildDuplicateSessionInput(source, hostId, options);
    return this.createSession(hostId, input);
  },

  async joinSessionByCode(userId: string, inviteCode: string, teamName?: string): Promise<string> {
    const cleanCode = parseInviteCode(inviteCode);
    if (!cleanCode) throw new Error('Saisis un code d’invitation.');

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const session = db.sessions.find((s) => parseInviteCode(s.invite_code) === cleanCode);
      if (!session) throw new Error(`Aucune session trouvée avec le code ${cleanCode}.`);
      const exists = db.participants.some((p) => p.session_id === session.id && p.user_id === userId);
      if (!exists) {
        db.participants.push({
          id: uid(),
          session_id: session.id,
          user_id: userId,
          team_name: session.mode === 'competitive_teams' ? teamName || 'Équipe A' : null,
          role: 'member',
          joined_at: new Date().toISOString(),
        });
        saveDemoDb(db);
      }
      return session.id;
    }

    const { data, error } = await supabase.rpc('join_session_by_code', {
      p_invite_code: cleanCode,
      p_team_name: teamName || null,
    });
    if (error) throw error;
    return String(data);
  },

  async updateSessionStatus(
    session: Session,
    action: 'start' | 'pause' | 'resume' | 'complete',
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const patch: Partial<Session> = {};

    if (action === 'start') {
      patch.status = 'active';
      patch.started_at = nowIso;
      patch.paused_at = null;
      patch.elapsed_seconds_before_pause = 0;
    } else if (action === 'pause') {
      patch.status = 'paused';
      patch.paused_at = nowIso;
      patch.elapsed_seconds_before_pause = getSessionElapsedSeconds(session);
      patch.started_at = null;
    } else if (action === 'resume') {
      patch.status = 'active';
      patch.started_at = nowIso;
      patch.paused_at = null;
    } else if (action === 'complete') {
      patch.status = 'completed';
      patch.ended_at = nowIso;
      patch.elapsed_seconds_before_pause = getSessionElapsedSeconds(session);
      patch.started_at = null;
      patch.paused_at = null;
    }

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.sessions.find((s) => s.id === session.id);
      if (target) {
        Object.assign(target, patch);
        saveDemoDb(db);
      }
      return;
    }

    const { error } = await supabase.from('sessions').update(patch).eq('id', session.id);
    if (error) throw error;
  },

  async autoCompleteSession(
    sessionId: string,
  ): Promise<{ session: Session; transitioned: boolean }> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.sessions.find((s) => s.id === sessionId);
      if (!target) {
        throw new Error('Session introuvable.');
      }
      if (target.status !== 'active') {
        return { session: { ...target }, transitioned: false };
      }

      const nowIso = new Date().toISOString();
      target.elapsed_seconds_before_pause = getSessionElapsedSeconds(target);
      target.status = 'completed';
      target.ended_at = nowIso;
      target.started_at = null;
      target.paused_at = null;
      saveDemoDb(db);
      return { session: { ...target }, transitioned: true };
    }

    const { data, error } = await supabase.rpc('auto_complete_session', {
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
      const { data: currentData, error: fetchErr } = await supabase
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
      const { data: updatedData, error: updErr } = await supabase
        .from('sessions')
        .update(patch)
        .eq('id', sessionId)
        .eq('status', 'active')
        .select('*')
        .maybeSingle();

      if (!updErr && updatedData) {
        return { session: updatedData as Session, transitioned: true };
      }

      const { data: latestData } = await supabase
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

  async addChallengeToSession(sessionId: string, draft: CreateChallengeDraft, sortOrder: number): Promise<void> {
    const clean = sanitizeChallengeDraft(draft);

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const session = db.sessions.find((s) => s.id === sessionId);
      if (!session) throw new Error('Session introuvable.');
      if (session.status === 'completed') {
        throw new Error('Impossible d’ajouter un défi à une session terminée.');
      }
      db.challenges.push({
        id: uid(),
        session_id: sessionId,
        ...clean,
        sort_order: sortOrder,
        created_at: new Date().toISOString(),
      });
      saveDemoDb(db);
      return;
    }

    const { error } = await supabase.from('challenges').insert({
      session_id: sessionId,
      ...clean,
      sort_order: sortOrder,
    });
    if (error) throw error;
  },

  async updateChallenge(challengeId: string, draft: CreateChallengeDraft): Promise<void> {
    const patch = sanitizeChallengeDraft(draft);

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.challenges.find((c) => c.id === challengeId);
      if (!target) {
        throw new Error('Défi introuvable.');
      }
      const session = db.sessions.find((s) => s.id === target.session_id);
      if (session?.status === 'completed') {
        throw new Error('Impossible de modifier un défi d’une session terminée.');
      }
      Object.assign(target, patch);
      saveDemoDb(db);
      return;
    }

    const { error } = await supabase
      .from('challenges')
      .update(patch)
      .eq('id', challengeId)
      .select('id')
      .single();
    if (error) throw error;
  },

  async deleteChallenge(challengeId: string): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      db.challenges = db.challenges.filter((c) => c.id !== challengeId);
      db.logs = db.logs.filter((l) => l.challenge_id !== challengeId);
      saveDemoDb(db);
      return;
    }

    const { error } = await supabase.from('challenges').delete().eq('id', challengeId);
    if (error) throw error;
  },

  async reorderChallenges(sessionId: string, orderedChallengeIds: string[]): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const orderMap = new Map(orderedChallengeIds.map((cid, idx) => [cid, idx]));
      for (const ch of db.challenges) {
        if (ch.session_id === sessionId && orderMap.has(ch.id)) {
          ch.sort_order = orderMap.get(ch.id)!;
        }
      }
      saveDemoDb(db);
      return;
    }

    const updates = orderedChallengeIds.map((cid, idx) =>
      supabase!.from('challenges').update({ sort_order: idx }).eq('id', cid).eq('session_id', sessionId),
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
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const exists = db.participants.some((p) => p.session_id === sessionId && p.user_id === userId);
      if (exists) return;
      const session = db.sessions.find((s) => s.id === sessionId);
      db.participants.push({
        id: uid(),
        session_id: sessionId,
        user_id: userId,
        team_name:
          session?.mode === 'competitive_teams' ? teamName?.trim() || 'Équipe A' : null,
        role: 'member',
        joined_at: new Date().toISOString(),
      });
      saveDemoDb(db);
      return;
    }

    const { error } = await supabase.from('session_participants').insert({
      session_id: sessionId,
      user_id: userId,
      team_name: teamName?.trim() || null,
      role: 'member',
    });
    if (error && error.code !== '23505') throw error;
  },

  async updateParticipantTeam(participantId: string, teamName: string | null): Promise<void> {
    const clean = teamName?.trim() || null;
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.participants.find((p) => p.id === participantId);
      if (target) {
        target.team_name = clean;
        saveDemoDb(db);
      }
      return;
    }

    const { error } = await supabase
      .from('session_participants')
      .update({ team_name: clean })
      .eq('id', participantId);
    if (error) throw error;
  },

  async removeParticipantFromSession(participantId: string): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      db.participants = db.participants.filter((p) => p.id !== participantId);
      saveDemoDb(db);
      return;
    }

    const { error } = await supabase.from('session_participants').delete().eq('id', participantId);
    if (error) throw error;
  },

  async updateSessionMode(sessionId: string, mode: SessionMode): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.sessions.find((s) => s.id === sessionId);
      if (!target) return;
      target.mode = mode;
      const sessionParts = db.participants.filter((p) => p.session_id === sessionId);
      if (mode === 'competitive_teams') {
        sessionParts.forEach((p, idx) => {
          if (!p.team_name) {
            p.team_name = idx % 2 === 0 ? 'Équipe A' : 'Équipe B';
          }
        });
      } else {
        sessionParts.forEach((p) => {
          p.team_name = null;
        });
      }
      saveDemoDb(db);
      return;
    }

    const { error } = await supabase.from('sessions').update({ mode }).eq('id', sessionId);
    if (error) throw error;

    const { data: parts, error: pErr } = await supabase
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
        return supabase!.from('session_participants').update({ team_name: nextTeam }).eq('id', p.id);
      });
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
    }
  },

  async updateSessionDetails(
    session: Session,
    updates: { title: string; description?: string | null; duration_seconds: number },
  ): Promise<void> {
    const cleanTitle = updates.title.trim();
    if (!cleanTitle) {
      throw new Error('Le titre de la session ne peut pas être vide.');
    }
    const cleanDescription = updates.description?.trim() || null;
    const durationSeconds = Math.round(Number(updates.duration_seconds));
    if (!Number.isFinite(durationSeconds) || durationSeconds < 60) {
      throw new Error('La durée de la session doit être d’au moins 1 minute.');
    }
    const elapsed = getSessionElapsedSeconds(session);
    if (session.status !== 'waiting' && durationSeconds < elapsed) {
      throw new Error('La durée ne peut pas être inférieure au temps déjà écoulé.');
    }

    const patch = {
      title: cleanTitle,
      description: cleanDescription,
      duration_seconds: durationSeconds,
    };

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.sessions.find((s) => s.id === session.id);
      if (!target) throw new Error('Session introuvable.');
      Object.assign(target, patch);
      saveDemoDb(db);
      return;
    }

    const { error } = await supabase.from('sessions').update(patch).eq('id', session.id);
    if (error) throw error;
  },

  async deleteSession(sessionId: string): Promise<void> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      db.sessions = db.sessions.filter((s) => s.id !== sessionId);
      db.participants = db.participants.filter((p) => p.session_id !== sessionId);
      db.challenges = db.challenges.filter((c) => c.session_id !== sessionId);
      db.logs = db.logs.filter((l) => l.session_id !== sessionId);
      db.reactions = (db.reactions || []).filter((r) => r.session_id !== sessionId);
      saveDemoDb(db);
      return;
    }
    const { error } = await supabase.from('sessions').delete().eq('id', sessionId);
    if (error) throw error;
  },

  // ======================== PROGRESS LOGS & PHOTOS ========================
  async addProgressLog(params: {
    sessionId: string;
    challengeId: string;
    userId: string;
    deltaValue: number;
    slotIndex?: number | null;
    note?: string | null;
    compressedPhoto?: CompressedImage | null;
  }): Promise<ProgressLog> {
    let photoPath: string | null = null;

    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const session = db.sessions.find((s) => s.id === params.sessionId);
      if (!session || !canLogProgressForSession(session)) {
        throw new Error('La session doit être lancée pour enregistrer une progression.');
      }
      if (params.compressedPhoto) {
        photoPath = params.compressedPhoto.dataUrl;
      }
      const row: ProgressLog = {
        id: uid(),
        session_id: params.sessionId,
        challenge_id: params.challengeId,
        user_id: params.userId,
        delta_value: params.deltaValue,
        slot_index: params.slotIndex ?? null,
        note: params.note?.trim() || null,
        photo_path: photoPath,
        photo_url: photoPath,
        created_at: new Date().toISOString(),
        deleted_at: null,
      };
      db.logs.unshift(row);
      saveDemoDb(db);
      return row;
    }

    const { data: sessRow, error: sessErr } = await supabase
      .from('sessions')
      .select('status')
      .eq('id', params.sessionId)
      .single();
    if (sessErr || !sessRow || !canLogProgressForSession(sessRow as Pick<Session, 'status'>)) {
      throw new Error('La session doit être lancée pour enregistrer une progression.');
    }

    if (params.compressedPhoto) {
      const ext = params.compressedPhoto.mimeType === 'image/webp' ? 'webp' : 'jpg';
      const storagePath = `${params.sessionId}/${params.userId}/${uid()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('challenge-photos')
        .upload(storagePath, params.compressedPhoto.blob, {
          contentType: params.compressedPhoto.mimeType,
          upsert: false,
        });
      if (uploadErr) throw uploadErr;
      photoPath = storagePath;
    }

    const { data, error } = await supabase
      .from('progress_logs')
      .insert({
        session_id: params.sessionId,
        challenge_id: params.challengeId,
        user_id: params.userId,
        delta_value: params.deltaValue,
        slot_index: params.slotIndex ?? null,
        note: params.note?.trim() || null,
        photo_path: photoPath,
      })
      .select()
      .single();
    if (error) throw error;
    const [resolved] = await resolvePhotoUrls([data as ProgressLog]);
    return resolved;
  },

  async undoProgressLog(logId: string): Promise<void> {
    const deletedAt = new Date().toISOString();
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const target = db.logs.find((l) => l.id === logId);
      if (target) {
        target.deleted_at = deletedAt;
        saveDemoDb(db);
      }
      return;
    }

    const { error } = await supabase
      .from('progress_logs')
      .update({ deleted_at: deletedAt })
      .eq('id', logId);
    if (error) throw error;
  },

  async toggleLogReaction(params: {
    sessionId: string;
    logId: string;
    userId: string;
    emoji: ReactionEmoji;
  }): Promise<'added' | 'removed'> {
    if (!isSupabaseConfigured || !supabase) {
      const db = loadDemoDb();
      const reactions = db.reactions || [];
      const existingIdx = reactions.findIndex(
        (r) => r.log_id === params.logId && r.user_id === params.userId && r.emoji === params.emoji,
      );
      if (existingIdx >= 0) {
        reactions.splice(existingIdx, 1);
        db.reactions = reactions;
        saveDemoDb(db);
        return 'removed';
      }
      reactions.push({
        id: uid(),
        session_id: params.sessionId,
        log_id: params.logId,
        user_id: params.userId,
        emoji: params.emoji,
        created_at: new Date().toISOString(),
      });
      db.reactions = reactions;
      saveDemoDb(db);
      return 'added';
    }

    const { data: existing, error: findErr } = await supabase
      .from('progress_log_reactions')
      .select('id')
      .eq('log_id', params.logId)
      .eq('user_id', params.userId)
      .eq('emoji', params.emoji)
      .maybeSingle();
    if (findErr) throw findErr;

    if (existing?.id) {
      const { error: delErr } = await supabase
        .from('progress_log_reactions')
        .delete()
        .eq('id', existing.id);
      if (delErr) throw delErr;
      return 'removed';
    }

    const { error: insErr } = await supabase.from('progress_log_reactions').insert({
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
    if (!isSupabaseConfigured || !supabase) {
      const handler = () => onChange();
      window.addEventListener('rush-defis-demo-update', handler);
      return () => window.removeEventListener('rush-defis-demo-update', handler);
    }

    const channel = supabase
      .channel(`session-live-${sessionId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'session_participants', filter: `session_id=eq.${sessionId}` },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'challenges', filter: `session_id=eq.${sessionId}` },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'progress_logs', filter: `session_id=eq.${sessionId}` },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'progress_log_reactions', filter: `session_id=eq.${sessionId}` },
        onChange,
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  },

  // ======================== EXERCISES CATALOG ========================
  async getExercises(): Promise<ExerciseDefinition[]> {
    if (!isSupabaseConfigured || !supabase) {
      return cloneCanonicalExercises();
    }

    const { data, error } = await supabase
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
