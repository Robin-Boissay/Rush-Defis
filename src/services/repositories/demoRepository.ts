import { computeCareerAchievements } from '../../lib/achievements';
import { generateInviteCode } from '../../lib/format';
import type { CompressedImage } from '../../lib/imageCompression';
import { parseInviteCode } from '../../lib/inviteCode';
import { computeFriendsLeague } from '../../lib/leagues';
import {
  buildSharedSessionsOverview,
  computeFriendAggregatedStats,
  sanitizeFeaturedHighlights,
} from '../../lib/profileHighlights';
import { canLogProgressForSession, getSessionElapsedSeconds } from '../../lib/stats';
import { buildDuplicateSessionInput, type DuplicateSessionOptions } from '../../lib/templates';
import type {
  CreateChallengeDraft, CreateSessionInput, ExerciseDefinition, FeaturedHighlight,
  FriendProfileOverview, FriendsLeagueData, Friendship, LeaguePeriod, Profile, ProgressLog,
  Session, SessionBundle, SessionMode, SessionRankingRule, SessionSummary,
} from '../../types';
import { DEMO_GUEST_USER_ID, loadDemoDb, saveDemoDb } from '../demoStore';
import {
  buildSessionDetailsPatch, buildSessionModePatch, buildSessionStatusPatch, buildSessionSummary,
  cloneCanonicalExercises, createSessionResyncController, resolveDraftExerciseId,
  resolveSessionRankingRule, sanitizeChallengeDraft, uid,
} from './helpers';
import type {
  AddProgressLogParams,
  DataRepository,
  SessionDetailsUpdate,
  SessionStatusAction,
  ToggleLogReactionParams,
} from './types';

function buildDemoEmailFromName(displayName: string): string {
  const slug =
    displayName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '') || 'joueur';
  return `${slug}@gmail.com`;
}

export const demoRepository: DataRepository = {
  async refreshSignedPhotoUrl(photoPath: string): Promise<string | null> {
    const trimmed = photoPath.trim();
    if (!trimmed) return null;
    return photoPath;
  },

  // ======================== AUTH & PROFILE ========================
  async getCurrentProfile(): Promise<Profile | null> {
    const db = loadDemoDb();
    if (!db.signedInUserId) return null;
    return db.profiles.find((p) => p.id === db.signedInUserId) || null;
  },

  async signInWithGoogle(): Promise<void> {
    const db = loadDemoDb();
    db.signedInUserId = 'demo-user-me';
    saveDemoDb(db);
  },

  async signInAsGuest(displayName: string): Promise<Profile> {
    const cleanName = displayName.trim().slice(0, 32);
    if (!cleanName) {
      throw new Error('Choisis un pseudo pour continuer en invité.');
    }

    const db = loadDemoDb();
    let guest = db.profiles.find((p) => p.id === DEMO_GUEST_USER_ID);
    if (guest) {
      guest.display_name = cleanName;
      guest.is_guest = true;
      delete guest.email;
    } else {
      const codeDigits = String(Math.floor(1000 + Math.random() * 9000));
      guest = {
        id: DEMO_GUEST_USER_ID,
        display_name: cleanName,
        avatar_url: null,
        friend_code: `INVITE#${codeDigits}`,
        is_guest: true,
        featured_highlights: [],
        created_at: new Date().toISOString(),
      };
      db.profiles.push(guest);
    }

    db.signedInUserId = DEMO_GUEST_USER_ID;
    saveDemoDb(db);
    return { ...guest };
  },

  async linkGoogleAccount(): Promise<void> {
    const db = loadDemoDb();
    if (!db.signedInUserId) {
      throw new Error('Aucun compte connecté à lier.');
    }
    const target = db.profiles.find((p) => p.id === db.signedInUserId);
    if (!target) {
      throw new Error('Profil introuvable.');
    }
    target.is_guest = false;
    if (!target.email) {
      target.email = buildDemoEmailFromName(target.display_name);
    }
    saveDemoDb(db);
  },

  async signOut(): Promise<void> {
    const db = loadDemoDb();
    db.signedInUserId = null;
    saveDemoDb(db);
  },

  async updateProfile(userId: string, displayName: string): Promise<Profile> {
    const trimmed = displayName.trim();
    if (!trimmed) throw new Error('Le pseudo ne peut pas être vide.');

    const db = loadDemoDb();
    const target = db.profiles.find((p) => p.id === userId);
    if (!target) throw new Error('Profil introuvable.');
    target.display_name = trimmed;
    saveDemoDb(db);
    return { ...target };
  },

  async updateAvatar(
    userId: string,
    avatar: CompressedImage | string | null,
  ): Promise<Profile> {
    const db = loadDemoDb();
    const target = db.profiles.find((p) => p.id === userId);
    if (!target) throw new Error('Profil introuvable.');

    if (avatar === null) {
      target.avatar_url = null;
    } else if (typeof avatar === 'string') {
      const trimmed = avatar.trim();
      target.avatar_url = trimmed.length > 0 ? trimmed : null;
    } else {
      target.avatar_url = avatar.dataUrl;
    }

    saveDemoDb(db);
    return { ...target };
  },

  async updateFeaturedHighlights(
    userId: string,
    highlights: FeaturedHighlight[],
  ): Promise<Profile> {
    const clean = sanitizeFeaturedHighlights(highlights);
    const db = loadDemoDb();
    const target = db.profiles.find((p) => p.id === userId);
    if (!target) throw new Error('Profil introuvable.');
    target.featured_highlights = clean;
    saveDemoDb(db);
    return { ...target, featured_highlights: clean };
  },

  // ======================== FRIENDS ========================
  async listFriendships(userId: string): Promise<Friendship[]> {
    const db = loadDemoDb();
    const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
    return db.friendships
      .filter((f) => f.requester_id === userId || f.addressee_id === userId)
      .map((f) => {
        const otherId = f.requester_id === userId ? f.addressee_id : f.requester_id;
        return { ...f, friend: profileMap.get(otherId) };
      });
  },

  async sendFriendRequest(userId: string, friendCode: string): Promise<void> {
    const cleanCode = friendCode.trim().toUpperCase();
    if (!cleanCode) throw new Error('Entre un code ami valide (ex: LUCAS#1904).');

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
  },

  async sendFriendRequestById(userId: string, targetUserId: string): Promise<void> {
    if (userId === targetUserId) return;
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
  },

  async respondFriendRequest(friendshipId: string, accept: boolean): Promise<void> {
    const db = loadDemoDb();
    if (accept) {
      const f = db.friendships.find((x) => x.id === friendshipId);
      if (f) f.status = 'accepted';
    } else {
      db.friendships = db.friendships.filter((x) => x.id !== friendshipId);
    }
    saveDemoDb(db);
  },

  async removeFriendship(friendshipId: string): Promise<void> {
    return demoRepository.respondFriendRequest(friendshipId, false);
  },

  async getFriendProfileOverview(
    viewerUserId: string,
    friendUserId: string,
  ): Promise<FriendProfileOverview> {
    const isSelf = viewerUserId === friendUserId;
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
  },

  async getFriendsLeague(userId: string, period: LeaguePeriod): Promise<FriendsLeagueData> {
    const db = loadDemoDb();
    const profileMap = new Map(db.profiles.map((p) => [p.id, p]));

    const memberIds = new Set<string>([userId]);
    for (const f of db.friendships) {
      if (f.status !== 'accepted') continue;
      if (f.requester_id === userId) {
        memberIds.add(f.addressee_id);
      } else if (f.addressee_id === userId) {
        memberIds.add(f.requester_id);
      }
    }

    const profiles: Profile[] = [];
    for (const id of memberIds) {
      const profile = profileMap.get(id);
      if (profile) {
        profiles.push({
          ...profile,
          featured_highlights: sanitizeFeaturedHighlights(profile.featured_highlights),
        });
      }
    }

    const relevantSessionIds = new Set<string>();
    for (const session of db.sessions) {
      if (memberIds.has(session.host_id)) {
        relevantSessionIds.add(session.id);
      }
    }
    for (const participant of db.participants) {
      if (memberIds.has(participant.user_id)) {
        relevantSessionIds.add(participant.session_id);
      }
    }

    const relevantBundles: SessionBundle[] = db.sessions
      .filter((s) => relevantSessionIds.has(s.id))
      .map((session) => ({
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

    return computeFriendsLeague({
      viewerUserId: userId,
      profiles,
      bundles: relevantBundles,
      period,
    });
  },

  // ======================== SESSIONS ========================
  async listMySessions(userId: string): Promise<SessionBundle[]> {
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
  },

  async listSessionSummaries(userId: string): Promise<SessionSummary[]> {
    const db = loadDemoDb();
    const profileMap = new Map(db.profiles.map((p) => [p.id, p]));
    const mySessionIds = new Set(
      db.participants.filter((p) => p.user_id === userId).map((p) => p.session_id),
    );
    const sessions = db.sessions
      .filter((s) => mySessionIds.has(s.id) || s.host_id === userId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return sessions.map((session) =>
      buildSessionSummary({
        session,
        participants: db.participants
          .filter((p) => p.session_id === session.id)
          .map((p) => ({ ...p, profile: profileMap.get(p.user_id) })),
        challenges: db.challenges
          .filter((c) => c.session_id === session.id)
          .sort((a, b) => a.sort_order - b.sort_order),
        logs: db.logs.filter((l) => l.session_id === session.id),
      }),
    );
  },

  async getSessionBundle(sessionId: string): Promise<SessionBundle | null> {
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
  },

  async createSession(hostId: string, input: CreateSessionInput): Promise<Session> {
    const inviteCode = generateInviteCode();
    const nowIso = new Date().toISOString();
    const db = loadDemoDb();

    const session: Session = {
      id: uid(),
      host_id: hostId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      mode: input.mode,
      ranking_rule: resolveSessionRankingRule(input.mode, input.ranking_rule),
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
  },

  async setSessionTemplate(sessionId: string, isTemplate: boolean): Promise<void> {
    const db = loadDemoDb();
    const target = db.sessions.find((s) => s.id === sessionId);
    if (target) {
      target.is_template = isTemplate;
      saveDemoDb(db);
    }
  },

  async listMyTemplates(userId: string): Promise<SessionBundle[]> {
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
  },

  async duplicateSession(
    sourceSessionId: string,
    hostId: string,
    options?: DuplicateSessionOptions,
  ): Promise<Session> {
    const source = await demoRepository.getSessionBundle(sourceSessionId);
    if (!source) {
      throw new Error('Session source introuvable.');
    }
    const input = buildDuplicateSessionInput(source, hostId, options);
    return demoRepository.createSession(hostId, input);
  },

  async joinSessionByCode(userId: string, inviteCode: string, teamName?: string): Promise<string> {
    const cleanCode = parseInviteCode(inviteCode);
    if (!cleanCode) throw new Error('Saisis un code d’invitation.');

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
  },

  async updateSessionStatus(session: Session, action: SessionStatusAction): Promise<void> {
    const patch = buildSessionStatusPatch(session, action);
    const db = loadDemoDb();
    const target = db.sessions.find((s) => s.id === session.id);
    if (target) {
      Object.assign(target, patch);
      saveDemoDb(db);
    }
  },

  async autoCompleteSession(
    sessionId: string,
  ): Promise<{ session: Session; transitioned: boolean }> {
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
  },

  async addChallengeToSession(
    sessionId: string,
    draft: CreateChallengeDraft,
    sortOrder: number,
  ): Promise<void> {
    const clean = sanitizeChallengeDraft(draft);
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
  },

  async updateChallenge(challengeId: string, draft: CreateChallengeDraft): Promise<void> {
    const patch = sanitizeChallengeDraft(draft);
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
  },

  async deleteChallenge(challengeId: string): Promise<void> {
    const db = loadDemoDb();
    db.challenges = db.challenges.filter((c) => c.id !== challengeId);
    db.logs = db.logs.filter((l) => l.challenge_id !== challengeId);
    saveDemoDb(db);
  },

  async reorderChallenges(sessionId: string, orderedChallengeIds: string[]): Promise<void> {
    const db = loadDemoDb();
    const orderMap = new Map(orderedChallengeIds.map((cid, idx) => [cid, idx]));
    for (const ch of db.challenges) {
      if (ch.session_id === sessionId && orderMap.has(ch.id)) {
        ch.sort_order = orderMap.get(ch.id)!;
      }
    }
    saveDemoDb(db);
  },

  async addParticipantToSession(
    sessionId: string,
    userId: string,
    teamName?: string | null,
  ): Promise<void> {
    const db = loadDemoDb();
    const exists = db.participants.some((p) => p.session_id === sessionId && p.user_id === userId);
    if (exists) return;
    const session = db.sessions.find((s) => s.id === sessionId);
    db.participants.push({
      id: uid(),
      session_id: sessionId,
      user_id: userId,
      team_name: session?.mode === 'competitive_teams' ? teamName?.trim() || 'Équipe A' : null,
      role: 'member',
      joined_at: new Date().toISOString(),
    });
    saveDemoDb(db);
  },

  async updateParticipantTeam(participantId: string, teamName: string | null): Promise<void> {
    const clean = teamName?.trim() || null;
    const db = loadDemoDb();
    const target = db.participants.find((p) => p.id === participantId);
    if (target) {
      target.team_name = clean;
      saveDemoDb(db);
    }
  },

  async removeParticipantFromSession(participantId: string): Promise<void> {
    const db = loadDemoDb();
    db.participants = db.participants.filter((p) => p.id !== participantId);
    saveDemoDb(db);
  },

  async updateSessionMode(
    sessionId: string,
    mode: SessionMode,
    rankingRule?: SessionRankingRule,
  ): Promise<void> {
    const db = loadDemoDb();
    const target = db.sessions.find((s) => s.id === sessionId);
    if (!target) return;
    Object.assign(target, buildSessionModePatch(mode, rankingRule, target.duration_seconds));
    const sessionParts = db.participants.filter((p) => p.session_id === sessionId);
    if (mode === 'competitive_teams') {
      sessionParts.forEach((p, idx) => {
        if (!p.team_name) p.team_name = idx % 2 === 0 ? 'Équipe A' : 'Équipe B';
      });
    } else {
      sessionParts.forEach((p) => {
        p.team_name = null;
      });
    }
    saveDemoDb(db);
  },

  async updateSessionDetails(session: Session, updates: SessionDetailsUpdate): Promise<void> {
    const patch = buildSessionDetailsPatch(session, updates);
    const db = loadDemoDb();
    const target = db.sessions.find((s) => s.id === session.id);
    if (!target) throw new Error('Session introuvable.');
    Object.assign(target, patch);
    saveDemoDb(db);
  },

  async deleteSession(sessionId: string): Promise<void> {
    const db = loadDemoDb();
    db.sessions = db.sessions.filter((s) => s.id !== sessionId);
    db.participants = db.participants.filter((p) => p.session_id !== sessionId);
    db.challenges = db.challenges.filter((c) => c.session_id !== sessionId);
    db.logs = db.logs.filter((l) => l.session_id !== sessionId);
    db.reactions = (db.reactions || []).filter((r) => r.session_id !== sessionId);
    saveDemoDb(db);
  },

  // ======================== PROGRESS LOGS & PHOTOS ========================
  async addProgressLog(params: AddProgressLogParams): Promise<ProgressLog> {
    const db = loadDemoDb();
    const session = db.sessions.find((s) => s.id === params.sessionId);
    if (!session || !canLogProgressForSession(session)) {
      throw new Error('La session doit être lancée pour enregistrer une progression.');
    }
    const photoPath = params.compressedPhoto ? params.compressedPhoto.dataUrl : null;
    const elapsedSec =
      typeof params.sessionElapsedSeconds === 'number' &&
      Number.isFinite(params.sessionElapsedSeconds)
        ? Math.max(0, Math.floor(params.sessionElapsedSeconds))
        : getSessionElapsedSeconds(session);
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
      session_elapsed_seconds: elapsedSec,
      created_at: new Date().toISOString(),
      deleted_at: null,
    };
    db.logs.unshift(row);
    saveDemoDb(db);
    return row;
  },

  async undoProgressLog(logId: string): Promise<void> {
    const deletedAt = new Date().toISOString();
    const db = loadDemoDb();
    const target = db.logs.find((l) => l.id === logId);
    if (target) {
      target.deleted_at = deletedAt;
      saveDemoDb(db);
    }
  },

  async toggleLogReaction(params: ToggleLogReactionParams): Promise<'added' | 'removed'> {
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
  },

  // ======================== REALTIME ========================
  subscribeSession(sessionId: string, onChange: () => void): () => void {
    void sessionId;
    const controller = createSessionResyncController(onChange);
    const handleDemoUpdate = () => {
      controller.schedule();
    };

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('rush-defis-demo-update', handleDemoUpdate);
    }

    return () => {
      controller.dispose();
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('rush-defis-demo-update', handleDemoUpdate);
      }
    };
  },

  // ======================== EXERCISES CATALOG ========================
  async getExercises(): Promise<ExerciseDefinition[]> {
    return cloneCanonicalExercises();
  },
};
