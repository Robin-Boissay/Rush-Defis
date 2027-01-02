import type { Challenge, ProgressLog } from '../../types';
import type { CompressedImage } from '../../lib/imageCompression';
import { loadPersistedStopwatch } from '../../lib/stopwatch';
import type { ActiveStopwatchPresence } from '../../lib/presence';

export type SessionTabKey = 'challenges' | 'leaderboard' | 'feed' | 'photos' | 'recap';
export type CategoryFilter = 'all' | 'sport' | 'gaming' | 'fun' | 'other';
export type ScopeFilter = 'all' | 'collective' | 'individual';

export interface LogProgressParams {
  challenge: Challenge;
  deltaValue: number;
  slotIndex?: number | null;
  note?: string | null;
  compressedPhoto?: CompressedImage | null;
}

export interface SessionConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'danger' | 'primary';
  onConfirm: () => Promise<void>;
}

export interface SessionToastState {
  text: string;
  log?: ProgressLog;
}

export const OPTIMISTIC_LOG_PREFIX = 'optimistic-';
export const QUERY_STALE_TIME_MS = 30_000;

export function isOptimisticLogId(logId: string): boolean {
  return logId.startsWith(OPTIMISTIC_LOG_PREFIX);
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === 'string' && err.trim()) return err;
  return fallback;
}

export function findActiveStopwatchPresence(
  sessionId: string,
  challenges: ReadonlyArray<Challenge>,
): ActiveStopwatchPresence | null {
  let active: ActiveStopwatchPresence | null = null;
  for (const ch of challenges) {
    if (ch.type !== 'timer') continue;
    const sw = loadPersistedStopwatch(sessionId, ch.id);
    if (!sw.running || sw.startedAtMs === null) continue;
    if (!active || sw.startedAtMs >= active.startedAtMs) {
      active = {
        challengeId: ch.id,
        challengeTitle: ch.title,
        startedAtMs: sw.startedAtMs,
        baseSeconds: sw.baseSeconds,
      };
    }
  }
  return active;
}

export function serializeStopwatchPresence(sw: ActiveStopwatchPresence | null): string {
  if (!sw) return '';
  return `${sw.challengeId}:${sw.challengeTitle}:${sw.startedAtMs}:${sw.baseSeconds}`;
}
