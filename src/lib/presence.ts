import type { Challenge, Profile, Session, SessionParticipant } from '../types';
import { isSupabaseConfigured, supabase } from './supabase';

export interface ActiveStopwatchPresence {
  challengeId: string;
  challengeTitle: string;
  startedAtMs: number;
  baseSeconds: number;
}

export interface SessionPresenceMember {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  onlineAt: string;
  activeStopwatch: ActiveStopwatchPresence | null;
}

export interface SubscribeSessionPresenceParams {
  sessionId: string;
  self: Omit<SessionPresenceMember, 'onlineAt'>;
  onSync: (members: SessionPresenceMember[]) => void;
}

export interface SessionPresenceHandle {
  updateStopwatch: (sw: ActiveStopwatchPresence | null) => void;
  unsubscribe: () => void;
}

const DEMO_DB_STORAGE_KEY = 'rush_defis_demo_db_v1';

interface ReadonlyDemoSnapshot {
  profiles?: Profile[];
  sessions?: Session[];
  participants?: SessionParticipant[];
  challenges?: Challenge[];
}

function sanitizeActiveStopwatch(raw: unknown): ActiveStopwatchPresence | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.challengeId !== 'string' ||
    !obj.challengeId.trim() ||
    typeof obj.challengeTitle !== 'string' ||
    !obj.challengeTitle.trim() ||
    typeof obj.startedAtMs !== 'number' ||
    !Number.isFinite(obj.startedAtMs) ||
    typeof obj.baseSeconds !== 'number' ||
    !Number.isFinite(obj.baseSeconds) ||
    obj.baseSeconds < 0
  ) {
    return null;
  }

  return {
    challengeId: obj.challengeId,
    challengeTitle: obj.challengeTitle,
    startedAtMs: obj.startedAtMs,
    baseSeconds: obj.baseSeconds,
  };
}

function sanitizePresenceEntry(raw: unknown, fallbackKey: string): SessionPresenceMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const userId =
    typeof obj.userId === 'string' && obj.userId.trim() ? obj.userId.trim() : fallbackKey.trim();
  const displayName = typeof obj.displayName === 'string' ? obj.displayName.trim() : '';

  if (!userId || !displayName) return null;

  const avatarUrl =
    typeof obj.avatarUrl === 'string' && obj.avatarUrl.trim() ? obj.avatarUrl : null;
  const onlineAt = typeof obj.onlineAt === 'string' && obj.onlineAt.trim() ? obj.onlineAt : '';

  return {
    userId,
    displayName,
    avatarUrl,
    onlineAt,
    activeStopwatch: sanitizeActiveStopwatch(obj.activeStopwatch),
  };
}

function pickPreferredMember(
  existing: SessionPresenceMember,
  candidate: SessionPresenceMember,
): SessionPresenceMember {
  // Préférer l'onglet qui a un chrono actif en cours
  if (candidate.activeStopwatch && !existing.activeStopwatch) {
    return candidate;
  }
  if (existing.activeStopwatch && !candidate.activeStopwatch) {
    return existing;
  }
  if (existing.activeStopwatch && candidate.activeStopwatch) {
    return candidate.activeStopwatch.startedAtMs >= existing.activeStopwatch.startedAtMs
      ? candidate
      : existing;
  }
  // Sinon garder la présence la plus récente
  if (candidate.onlineAt && (!existing.onlineAt || candidate.onlineAt > existing.onlineAt)) {
    return candidate;
  }
  return existing;
}

export function parseSupabasePresenceState(
  state: Record<string, ReadonlyArray<unknown>> | null | undefined,
): SessionPresenceMember[] {
  if (!state || typeof state !== 'object') return [];

  const byUserId = new Map<string, SessionPresenceMember>();

  for (const [key, metas] of Object.entries(state)) {
    if (!Array.isArray(metas)) continue;
    for (const meta of metas) {
      const parsed = sanitizePresenceEntry(meta, key);
      if (!parsed) continue;
      const existing = byUserId.get(parsed.userId);
      if (!existing) {
        byUserId.set(parsed.userId, parsed);
      } else {
        byUserId.set(parsed.userId, pickPreferredMember(existing, parsed));
      }
    }
  }

  return Array.from(byUserId.values());
}

export function computeLivePresenceStopwatchSeconds(
  sw: ActiveStopwatchPresence | null | undefined,
  nowMs = Date.now(),
): number {
  if (!sw) return 0;
  const base = Number.isFinite(sw.baseSeconds) && sw.baseSeconds > 0 ? sw.baseSeconds : 0;
  const startedAt = Number.isFinite(sw.startedAtMs) ? sw.startedAtMs : nowMs;
  const extra = Math.max(0, (nowMs - startedAt) / 1000);
  return Math.floor(base + extra);
}

export function sortPresenceMembers(
  members: ReadonlyArray<SessionPresenceMember>,
  currentUserId?: string | null,
): SessionPresenceMember[] {
  return [...members].sort((a, b) => {
    const aIsSelf = Boolean(currentUserId && a.userId === currentUserId);
    const bIsSelf = Boolean(currentUserId && b.userId === currentUserId);
    if (aIsSelf !== bIsSelf) return aIsSelf ? -1 : 1;

    const aHasStopwatch = a.activeStopwatch !== null;
    const bHasStopwatch = b.activeStopwatch !== null;
    if (aHasStopwatch !== bHasStopwatch) return aHasStopwatch ? -1 : 1;

    const byName = a.displayName.localeCompare(b.displayName, 'fr', { sensitivity: 'base' });
    if (byName !== 0) return byName;

    return a.userId.localeCompare(b.userId);
  });
}

function readDemoSnapshotReadonly(): ReadonlyDemoSnapshot | null {
  try {
    if (typeof globalThis.localStorage === 'undefined') return null;
    const raw = globalThis.localStorage.getItem(DEMO_DB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as ReadonlyDemoSnapshot;
  } catch {
    return null;
  }
}

function buildSimulatedDemoPeers(
  sessionId: string,
  selfUserId: string,
  nowMs: number,
): SessionPresenceMember[] {
  const snapshot = readDemoSnapshotReadonly();
  if (!snapshot) return [];

  const session = snapshot.sessions?.find((s) => s.id === sessionId);
  if (!session || (session.status !== 'active' && session.status !== 'waiting')) {
    return [];
  }

  const profilesById = new Map<string, Profile>(
    (snapshot.profiles ?? []).map((profile) => [profile.id, profile]),
  );

  const otherParticipants = (snapshot.participants ?? [])
    .filter(
      (participant) => participant.session_id === sessionId && participant.user_id !== selfUserId,
    )
    .slice(0, 2);

  if (otherParticipants.length === 0) return [];

  const timerChallenge =
    session.status === 'active'
      ? ((snapshot.challenges ?? []).find(
          (challenge) => challenge.session_id === sessionId && challenge.type === 'timer',
        ) ?? null)
      : null;

  return otherParticipants.map((participant, idx) => {
    const profile = profilesById.get(participant.user_id);
    const activeStopwatch: ActiveStopwatchPresence | null =
      idx === 0 && timerChallenge
        ? {
            challengeId: timerChallenge.id,
            challengeTitle: timerChallenge.title,
            startedAtMs: nowMs - 42_000,
            baseSeconds: 30,
          }
        : null;

    return {
      userId: participant.user_id,
      displayName: profile?.display_name ?? 'Coéquipier',
      avatarUrl: profile?.avatar_url ?? null,
      onlineAt: new Date(nowMs - (idx + 1) * 60_000).toISOString(),
      activeStopwatch,
    };
  });
}

export function subscribeSessionPresence(
  params: SubscribeSessionPresenceParams,
): SessionPresenceHandle {
  const { sessionId, self, onSync } = params;
  const nowMs = Date.now();
  const onlineAt = new Date(nowMs).toISOString();
  let currentStopwatch: ActiveStopwatchPresence | null = self.activeStopwatch ?? null;
  let disposed = false;

  const buildSelfPayload = (): SessionPresenceMember => ({
    userId: self.userId,
    displayName: self.displayName,
    avatarUrl: self.avatarUrl,
    onlineAt,
    activeStopwatch: currentStopwatch,
  });

  if (!isSupabaseConfigured || !supabase) {
    const simulatedPeers = buildSimulatedDemoPeers(sessionId, self.userId, nowMs);

    const emitDemoSync = () => {
      if (disposed) return;
      onSync(sortPresenceMembers([buildSelfPayload(), ...simulatedPeers], self.userId));
    };

    emitDemoSync();

    return {
      updateStopwatch(sw: ActiveStopwatchPresence | null) {
        if (disposed) return;
        currentStopwatch = sw;
        emitDemoSync();
      },
      unsubscribe() {
        disposed = true;
      },
    };
  }

  const client = supabase;
  let subscribed = false;

  const channel = client.channel(`presence-session-${sessionId}`, {
    config: {
      presence: {
        key: self.userId,
      },
    },
  });

  const emitSupabaseSync = () => {
    if (disposed) return;
    const rawState = channel.presenceState() as Record<string, ReadonlyArray<unknown>>;
    const members = parseSupabasePresenceState(rawState);
    onSync(sortPresenceMembers(members, self.userId));
  };

  channel
    .on('presence', { event: 'sync' }, emitSupabaseSync)
    .on('presence', { event: 'join' }, emitSupabaseSync)
    .on('presence', { event: 'leave' }, emitSupabaseSync)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED' && !disposed) {
        subscribed = true;
        void channel.track(buildSelfPayload()).catch(() => {});
      }
    });

  return {
    updateStopwatch(sw: ActiveStopwatchPresence | null) {
      if (disposed) return;
      currentStopwatch = sw;
      if (subscribed) {
        void channel.track(buildSelfPayload()).catch(() => {});
      }
    },
    unsubscribe() {
      if (disposed) return;
      disposed = true;
      subscribed = false;
      void channel.untrack().catch(() => {});
      void client.removeChannel(channel).catch(() => {});
    },
  };
}
