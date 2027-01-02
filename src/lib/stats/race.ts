import type { Challenge, ProgressLog, Session } from '../../types';
import { getSessionElapsedSeconds } from './clock';

export interface ParticipantRaceFinish {
  finished: boolean;
  finishElapsedSeconds: number | null;
  finishCreatedAtMs: number | null;
}

export interface RaceSortableParticipant {
  finishElapsedSeconds?: number | null;
  finishCreatedAtMs?: number | null;
  completionPct: number;
  completedIndividual: number;
  repsTotal: number;
  timerSecondsTotal: number;
  actionsCount: number;
}

/**
 * Formate un chrono de course de façon compacte et lisible :
 * - < 1h : `MM:SS` (ex. `04:18`)
 * - >= 1h : `H:MM:SS` (ex. `1:04:18`)
 */
export function formatRaceTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) {
    return `${h}:${pad(m)}:${pad(s)}`;
  }
  return `${pad(m)}:${pad(s)}`;
}

/**
 * Formate un écart au leader façon chronométrage sportif (`+12s`, `+1m 05s`, `+1h 02m`).
 */
export function formatRaceDelta(deltaSeconds: number): string {
  const safe = Math.max(0, Math.round(deltaSeconds));
  if (safe === 0) return 'Ex æquo';
  if (safe < 60) return `+${safe}s`;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return m > 0 ? `+${h}h ${String(m).padStart(2, '0')}m` : `+${h}h`;
  }
  return s > 0 ? `+${m}m ${String(s).padStart(2, '0')}s` : `+${m}m`;
}

function resolveLogElapsedSeconds(session: Session, log: ProgressLog): number {
  if (
    typeof log.session_elapsed_seconds === 'number' &&
    Number.isFinite(log.session_elapsed_seconds) &&
    log.session_elapsed_seconds >= 0
  ) {
    return Math.floor(log.session_elapsed_seconds);
  }

  const logMs = new Date(log.created_at).getTime();
  if (session.started_at && Number.isFinite(logMs)) {
    const startMs = new Date(session.started_at).getTime();
    if (Number.isFinite(startMs)) {
      const running = Math.max(0, Math.floor((logMs - startMs) / 1000));
      const raw = Math.max(0, (session.elapsed_seconds_before_pause || 0) + running);
      return session.duration_seconds > 0 ? Math.min(session.duration_seconds, raw) : raw;
    }
  }

  return getSessionElapsedSeconds(session, Number.isFinite(logMs) ? logMs : Date.now());
}

/**
 * Rejoue chronologiquement les logs actifs (non soft-deleted) d'un participant
 * pour déterminer l'instant exact où il a validé 100 % des défis notés de la course.
 *
 * - Résistant aux pauses/reprises (grâce à `log.session_elapsed_seconds`).
 * - Résistant aux logs bonus ajoutés après avoir fini (le chrono reste figé sur le log de validation).
 * - Résistant à l'Undo (les logs `deleted_at !== null` sont ignorés, rouvrant la course si besoin).
 */
export function computeParticipantRaceFinish(params: {
  session: Session;
  challenges: Challenge[];
  activeLogs: ProgressLog[];
  userId: string;
}): ParticipantRaceFinish {
  const { session, challenges, activeLogs, userId } = params;
  const scoredChallenges = challenges.filter((c) => c.type !== 'photo_periodic');
  if (scoredChallenges.length === 0) {
    return { finished: false, finishElapsedSeconds: null, finishCreatedAtMs: null };
  }

  const scoredById = new Map(scoredChallenges.map((c) => [c.id, c]));
  const userLogs = activeLogs
    .filter((l) => !l.deleted_at && l.user_id === userId && scoredById.has(l.challenge_id))
    .sort((a, b) => {
      const diff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });

  if (userLogs.length === 0) {
    return { finished: false, finishElapsedSeconds: null, finishCreatedAtMs: null };
  }

  // Vérifier d'abord que le total final (en tenant compte d'éventuelles annulations/deltas) atteint bien 100 %
  const finalTotals = new Map<string, number>();
  for (const log of userLogs) {
    finalTotals.set(
      log.challenge_id,
      (finalTotals.get(log.challenge_id) ?? 0) + Number(log.delta_value),
    );
  }
  const allFinallyCompleted = scoredChallenges.every((c) => {
    const val = finalTotals.get(c.id) ?? 0;
    return c.type === 'boolean' ? val > 0 : val >= c.target_value;
  });
  if (!allFinallyCompleted) {
    return { finished: false, finishElapsedSeconds: null, finishCreatedAtMs: null };
  }

  // Rejouer chronologiquement pour trouver le premier log où tous les défis sont simultanément >= cible
  const runningTotals = new Map<string, number>();
  const completedIds = new Set<string>();

  for (const log of userLogs) {
    const ch = scoredById.get(log.challenge_id)!;
    const nextVal = (runningTotals.get(ch.id) ?? 0) + Number(log.delta_value);
    runningTotals.set(ch.id, nextVal);

    const isChallengeDone = ch.type === 'boolean' ? nextVal > 0 : nextVal >= ch.target_value;
    if (isChallengeDone) {
      completedIds.add(ch.id);
    } else {
      completedIds.delete(ch.id);
    }

    if (completedIds.size === scoredChallenges.length) {
      const createdAtMs = new Date(log.created_at).getTime();
      return {
        finished: true,
        finishElapsedSeconds: resolveLogElapsedSeconds(session, log),
        finishCreatedAtMs: Number.isFinite(createdAtMs) ? createdAtMs : null,
      };
    }
  }

  return { finished: false, finishElapsedSeconds: null, finishCreatedAtMs: null };
}

/**
 * Trie les participants d'une course au chrono :
 * 1. Arrivés en premier, du chrono le plus court au plus long (départage au timestamp exact `finishCreatedAtMs`).
 * 2. En cours / non terminés ensuite, par % d'avancement décroissant puis volume.
 */
export function sortRaceStandings<T extends RaceSortableParticipant>(participants: T[]): T[] {
  return [...participants].sort((a, b) => {
    const aFinished =
      typeof a.finishElapsedSeconds === 'number' && Number.isFinite(a.finishElapsedSeconds);
    const bFinished =
      typeof b.finishElapsedSeconds === 'number' && Number.isFinite(b.finishElapsedSeconds);

    if (aFinished && bFinished) {
      const elapsedDiff = (a.finishElapsedSeconds as number) - (b.finishElapsedSeconds as number);
      if (elapsedDiff !== 0) return elapsedDiff;
      const aMs = a.finishCreatedAtMs ?? Number.MAX_SAFE_INTEGER;
      const bMs = b.finishCreatedAtMs ?? Number.MAX_SAFE_INTEGER;
      if (aMs !== bMs) return aMs - bMs;
      return b.actionsCount - a.actionsCount;
    }

    if (aFinished !== bFinished) {
      return aFinished ? -1 : 1;
    }

    return (
      b.completionPct - a.completionPct ||
      b.completedIndividual - a.completedIndividual ||
      b.repsTotal + b.timerSecondsTotal - (a.repsTotal + a.timerSecondsTotal) ||
      b.actionsCount - a.actionsCount
    );
  });
}
