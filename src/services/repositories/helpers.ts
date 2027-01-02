import { CANONICAL_EXERCISES, resolveCanonicalExercise } from '../../lib/exercises';
import {
  computeStandings,
  getActiveLogs,
  getSessionElapsedSeconds,
  isTimeRaceSession,
} from '../../lib/stats';
import type {
  Challenge,
  CreateChallengeDraft,
  ExerciseDefinition,
  ProgressLog,
  Session,
  SessionMode,
  SessionParticipant,
  SessionRankingRule,
  SessionSummary,
} from '../../types';
import type { SessionDetailsUpdate, SessionStatusAction } from './types';

export const SIGNED_PHOTO_TTL_SECONDS = 86400; // 24 heures (marathons longue durée)
export const REALTIME_DEBOUNCE_MS = 250;

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export function resolveSessionRankingRule(
  mode: SessionMode,
  rankingRule?: SessionRankingRule | null,
): SessionRankingRule {
  return mode === 'competitive_solo' && rankingRule === 'time' ? 'time' : 'points';
}

export function buildSessionModePatch(
  mode: SessionMode,
  rankingRule?: SessionRankingRule | null,
  currentDurationSeconds?: number,
): Partial<Session> {
  const resolvedRule = resolveSessionRankingRule(mode, rankingRule);
  const patch: Partial<Session> = {
    mode,
    ranking_rule: resolvedRule,
  };
  if (
    resolvedRule !== 'time' &&
    typeof currentDurationSeconds === 'number' &&
    currentDurationSeconds < 60
  ) {
    patch.duration_seconds = 3600;
  }
  return patch;
}

export function isRankingRuleSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: string; message?: string; details?: string };
  const msg = `${e.message || ''} ${e.details || ''}`.toLowerCase();
  return (
    e.code === 'PGRST204' ||
    e.code === '42703' ||
    msg.includes('ranking_rule') ||
    msg.includes('sessions_duration_seconds_check') ||
    (e.code === '23514' && msg.includes('duration_seconds'))
  );
}

export function formatSessionWriteError(error: unknown): Error {
  if (isRankingRuleSchemaError(error)) {
    return new Error(
      'Base Supabase non à jour pour le mode « Au chrono » : exécute le script SQL de migration (supabase/migrations/20270102172000_solo_race_chrono.sql puis 20270102180000_fix_sessions_duration_check.sql) dans ton Supabase SQL Editor.',
    );
  }
  if (error instanceof Error) return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = String((error as { message?: unknown }).message || '').trim();
    if (msg) return new Error(msg);
  }
  return new Error('Erreur lors de la création.');
}

export function cloneCanonicalExercises(): ExerciseDefinition[] {
  return CANONICAL_EXERCISES.map((ex) => ({
    ...ex,
    default_quick_steps: [...ex.default_quick_steps],
    aliases: [...ex.aliases],
  }));
}

export function normalizeChallengeRow(challenge: Challenge): Challenge {
  return {
    ...challenge,
    exercise_id: challenge.exercise_id ?? null,
  };
}

export function resolveDraftExerciseId(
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

export function sanitizeChallengeDraft(draft: CreateChallengeDraft) {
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

export function isStoragePhotoPath(photoPath: string | null | undefined): photoPath is string {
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

export function buildSessionStatusPatch(
  session: Session,
  action: SessionStatusAction,
  nowIso = new Date().toISOString(),
): Partial<Session> {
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

  return patch;
}

export function buildSessionDetailsPatch(
  session: Session,
  updates: SessionDetailsUpdate,
): { title: string; description: string | null; duration_seconds: number } {
  const cleanTitle = updates.title.trim();
  if (!cleanTitle) {
    throw new Error('Le titre de la session ne peut pas être vide.');
  }
  const cleanDescription = updates.description?.trim() || null;
  const durationSeconds = Math.round(Number(updates.duration_seconds));
  const allowUnlimited = isTimeRaceSession(session);
  if (
    !Number.isFinite(durationSeconds) ||
    (allowUnlimited ? durationSeconds !== 0 && durationSeconds < 60 : durationSeconds < 60)
  ) {
    throw new Error('La durée de la session doit être d’au moins 1 minute.');
  }
  const elapsed = getSessionElapsedSeconds(session);
  if (session.status !== 'waiting' && durationSeconds > 0 && durationSeconds < elapsed) {
    throw new Error('La durée ne peut pas être inférieure au temps déjà écoulé.');
  }

  return {
    title: cleanTitle,
    description: cleanDescription,
    duration_seconds: durationSeconds,
  };
}

export type SessionSummaryLogRow = Pick<
  ProgressLog,
  | 'id'
  | 'session_id'
  | 'challenge_id'
  | 'user_id'
  | 'delta_value'
  | 'slot_index'
  | 'photo_path'
  | 'created_at'
  | 'deleted_at'
> & {
  note?: string | null;
  photo_url?: string | null;
};

export interface SessionSummaryInput {
  session: Session;
  participants: SessionParticipant[];
  challenges: Challenge[];
  logs: SessionSummaryLogRow[];
}

export function buildSessionSummary(input: SessionSummaryInput): SessionSummary {
  const normalizedChallenges = input.challenges.map(normalizeChallengeRow);
  const normalizedLogs: ProgressLog[] = input.logs.map((log) => ({
    ...log,
    note: log.note ?? null,
    photo_url: log.photo_url ?? null,
  }));

  const activeLogs = getActiveLogs(normalizedLogs);
  const standings = computeStandings({
    session: input.session,
    participants: input.participants,
    challenges: normalizedChallenges,
    logs: activeLogs,
  });

  const activePhotoChallenges = normalizedChallenges.filter((c) => c.type === 'photo_periodic');
  const filledPhotoSlotsByChallenge: Record<string, number[]> = {};
  for (const ch of activePhotoChallenges) {
    const slots = new Set<number>();
    for (const log of activeLogs) {
      if (log.challenge_id === ch.id && typeof log.slot_index === 'number') {
        slots.add(log.slot_index);
      }
    }
    filledPhotoSlotsByChallenge[ch.id] = Array.from(slots).sort((a, b) => a - b);
  }

  const photoCount = activeLogs.filter((l) => Boolean(l.photo_path || l.photo_url)).length;
  const topParticipant = standings.participants[0];
  const mvpName = topParticipant
    ? isTimeRaceSession(input.session)
      ? topParticipant.finishElapsedSeconds != null || topParticipant.completionPct > 0
        ? topParticipant.profile.display_name
        : null
      : topParticipant.points > 0
        ? topParticipant.profile.display_name
        : null
    : null;

  return {
    session: input.session,
    participants: input.participants,
    overallCompletionPct: standings.overallCompletionPct,
    completedChallengesCount: standings.completedChallengesCount,
    totalChallengeInstances: standings.totalChallengeInstances,
    challengesCount: normalizedChallenges.length,
    challengeTitles: normalizedChallenges.map((c) => c.title),
    photoCount,
    activePhotoChallenges,
    filledPhotoSlotsByChallenge,
    mvpName,
  };
}

export interface SessionResyncController {
  schedule: () => void;
  dispose: () => void;
}

export function createSessionResyncController(
  onChange: () => void,
  debounceMs = REALTIME_DEBOUNCE_MS,
): SessionResyncController {
  let disposed = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;

  const clearPendingTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const schedule = () => {
    if (disposed) return;
    clearPendingTimer();
    timerId = setTimeout(() => {
      timerId = null;
      if (!disposed) {
        onChange();
      }
    }, debounceMs);
  };

  const handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      schedule();
    }
  };

  const handleOnline = () => {
    schedule();
  };

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', handleOnline);
  }

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearPendingTimer();
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('online', handleOnline);
    }
  };

  return { schedule, dispose };
}

export function groupBySessionId<T extends { session_id: string }>(items: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const bucket = map.get(item.session_id);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(item.session_id, [item]);
    }
  }
  return map;
}
