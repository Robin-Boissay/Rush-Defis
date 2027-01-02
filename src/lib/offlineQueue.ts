import { useEffect, useState } from 'react';
import type { ReactionEmoji } from '../types';

export const OFFLINE_QUEUE_STORAGE_KEY = 'rush_defis_offline_queue_v1';
export const OFFLINE_QUEUE_EVENT = 'rush-defis-offline-queue-update';
export const MAX_OFFLINE_ATTEMPTS = 5;

const VALID_REACTION_EMOJIS = new Set<string>(['🔥', '💪', '👏', '🏆', '😂']);

export interface AddLogOfflineAction {
  type: 'add_log';
  sessionId: string;
  challengeId: string;
  userId: string;
  deltaValue: number;
  slotIndex?: number | null;
  note?: string | null;
}

export interface UndoLogOfflineAction {
  type: 'undo_log';
  sessionId: string;
  logId: string;
}

export interface ToggleReactionOfflineAction {
  type: 'toggle_reaction';
  sessionId: string;
  logId: string;
  userId: string;
  emoji: ReactionEmoji;
}

export type OfflineActionInput =
  AddLogOfflineAction | UndoLogOfflineAction | ToggleReactionOfflineAction;

export type OfflineQueueItem = OfflineActionInput & {
  id: string;
  createdAt: string;
  attempts: number;
  lastError?: string | null;
};

export type OfflineActionExecutor = (item: OfflineQueueItem) => Promise<void>;

export interface FlushOfflineQueueResult {
  processed: number;
  failed: number;
  dropped: number;
  remaining: number;
  stoppedOnNetworkError: boolean;
  skippedDueToLock?: boolean;
}

let isFlushingQueue = false;

function getStorage(): Storage | null {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function generateQueueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `oq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function emitQueueUpdate(count: number): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT, { detail: { count } }));
  } catch {
    // Environnement sans CustomEvent complet : ignorer silencieusement
  }
}

function sanitizeQueueItem(raw: unknown): OfflineQueueItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.sessionId !== 'string' || !obj.sessionId.trim()) return null;

  const createdAt =
    typeof obj.createdAt === 'string' && obj.createdAt.trim()
      ? obj.createdAt
      : new Date().toISOString();
  const attempts =
    typeof obj.attempts === 'number' && Number.isFinite(obj.attempts) && obj.attempts >= 0
      ? Math.floor(obj.attempts)
      : 0;
  const lastError = typeof obj.lastError === 'string' ? obj.lastError : null;

  if (obj.type === 'add_log') {
    if (
      typeof obj.challengeId !== 'string' ||
      !obj.challengeId.trim() ||
      typeof obj.userId !== 'string' ||
      !obj.userId.trim() ||
      typeof obj.deltaValue !== 'number' ||
      !Number.isFinite(obj.deltaValue)
    ) {
      return null;
    }
    return {
      type: 'add_log',
      id: obj.id,
      sessionId: obj.sessionId,
      challengeId: obj.challengeId,
      userId: obj.userId,
      deltaValue: obj.deltaValue,
      slotIndex:
        typeof obj.slotIndex === 'number' && Number.isFinite(obj.slotIndex) ? obj.slotIndex : null,
      note: typeof obj.note === 'string' ? obj.note : null,
      createdAt,
      attempts,
      lastError,
    };
  }

  if (obj.type === 'undo_log') {
    if (typeof obj.logId !== 'string' || !obj.logId.trim()) return null;
    return {
      type: 'undo_log',
      id: obj.id,
      sessionId: obj.sessionId,
      logId: obj.logId,
      createdAt,
      attempts,
      lastError,
    };
  }

  if (obj.type === 'toggle_reaction') {
    if (
      typeof obj.logId !== 'string' ||
      !obj.logId.trim() ||
      typeof obj.userId !== 'string' ||
      !obj.userId.trim() ||
      typeof obj.emoji !== 'string' ||
      !VALID_REACTION_EMOJIS.has(obj.emoji)
    ) {
      return null;
    }
    return {
      type: 'toggle_reaction',
      id: obj.id,
      sessionId: obj.sessionId,
      logId: obj.logId,
      userId: obj.userId,
      emoji: obj.emoji as ReactionEmoji,
      createdAt,
      attempts,
      lastError,
    };
  }

  return null;
}

function saveOfflineQueue(items: OfflineQueueItem[]): void {
  const storage = getStorage();
  if (storage) {
    try {
      if (items.length === 0) {
        storage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
      } else {
        storage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(items));
      }
    } catch {
      // Quota plein ou stockage indisponible : ignorer silencieusement
    }
  }
  emitQueueUpdate(items.length);
}

function extractErrorMessage(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message || err.name;
  if (err && typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.message === 'string' && rec.message.trim()) return rec.message;
    if (typeof rec.name === 'string' && rec.name.trim()) return rec.name;
  }
  return 'Erreur inconnue';
}

export function loadOfflineQueue(): OfflineQueueItem[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const items: OfflineQueueItem[] = [];
    for (const entry of parsed) {
      const sanitized = sanitizeQueueItem(entry);
      if (sanitized) items.push(sanitized);
    }
    return items;
  } catch {
    return [];
  }
}

export function enqueueOfflineAction(action: OfflineActionInput): OfflineQueueItem {
  const queue = loadOfflineQueue();
  const baseMeta = {
    id: generateQueueId(),
    createdAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
  };

  let item: OfflineQueueItem;
  if (action.type === 'add_log') {
    item = {
      ...baseMeta,
      type: 'add_log',
      sessionId: action.sessionId,
      challengeId: action.challengeId,
      userId: action.userId,
      deltaValue: action.deltaValue,
      slotIndex: action.slotIndex ?? null,
      note: action.note ?? null,
    };
  } else if (action.type === 'undo_log') {
    item = {
      ...baseMeta,
      type: 'undo_log',
      sessionId: action.sessionId,
      logId: action.logId,
    };
  } else {
    item = {
      ...baseMeta,
      type: 'toggle_reaction',
      sessionId: action.sessionId,
      logId: action.logId,
      userId: action.userId,
      emoji: action.emoji,
    };
  }

  queue.push(item);
  saveOfflineQueue(queue);
  return item;
}

export function removeOfflineAction(id: string): boolean {
  const queue = loadOfflineQueue();
  const next = queue.filter((item) => item.id !== id);
  if (next.length === queue.length) return false;
  saveOfflineQueue(next);
  return true;
}

export function clearOfflineQueue(sessionId?: string): void {
  const queue = loadOfflineQueue();
  if (!sessionId) {
    if (queue.length === 0) {
      const storage = getStorage();
      try {
        storage?.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
      } catch {
        // Ignorer
      }
      return;
    }
    saveOfflineQueue([]);
    return;
  }

  const next = queue.filter((item) => item.sessionId !== sessionId);
  if (next.length !== queue.length) {
    saveOfflineQueue(next);
  }
}

export function getOfflineQueueCount(sessionId?: string): number {
  const queue = loadOfflineQueue();
  if (!sessionId) return queue.length;
  return queue.filter((item) => item.sessionId === sessionId).length;
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  if (err == null) return false;

  let name = '';
  let message = '';
  let code = '';
  let status: number | null = null;

  if (typeof err === 'string') {
    message = err;
  } else if (err instanceof Error) {
    name = err.name || '';
    message = err.message || '';
    const extra = err as Error & { code?: unknown; status?: unknown };
    if (typeof extra.code === 'string') code = extra.code;
    if (typeof extra.status === 'number') status = extra.status;
  } else if (typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (typeof rec.name === 'string') name = rec.name;
    if (typeof rec.message === 'string') message = rec.message;
    if (typeof rec.code === 'string') code = rec.code;
    if (typeof rec.status === 'number') status = rec.status;
  }

  if (status === 0 || status === 408) {
    return true;
  }

  if (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    code === 'ECONNABORTED' ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === 'ERR_NETWORK' ||
    code === 'ERR_INTERNET_DISCONNECTED'
  ) {
    return true;
  }

  const combined = `${name} ${code} ${message}`.toLowerCase();
  const networkPatterns = [
    'failed to fetch',
    'load failed',
    'fetch failed',
    'networkerror',
    'network error',
    'network request failed',
    'net::err_',
    'internet disconnected',
    'offline',
    'timeout',
    'timed out',
    'socket hang up',
    'connection lost',
    'connection reset',
    'the internet connection appears to be offline',
  ];

  return networkPatterns.some((pattern) => combined.includes(pattern));
}

export async function flushOfflineQueue(
  executor: OfflineActionExecutor,
): Promise<FlushOfflineQueueResult> {
  if (isFlushingQueue) {
    return {
      processed: 0,
      failed: 0,
      dropped: 0,
      remaining: loadOfflineQueue().length,
      stoppedOnNetworkError: false,
      skippedDueToLock: true,
    };
  }

  const initialQueue = loadOfflineQueue();
  if (initialQueue.length === 0) {
    return {
      processed: 0,
      failed: 0,
      dropped: 0,
      remaining: 0,
      stoppedOnNetworkError: false,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      processed: 0,
      failed: 0,
      dropped: 0,
      remaining: initialQueue.length,
      stoppedOnNetworkError: true,
    };
  }

  isFlushingQueue = true;
  let processed = 0;
  let failed = 0;
  let dropped = 0;
  let stoppedOnNetworkError = false;
  const attemptedInPass = new Set<string>();

  try {
    while (true) {
      const currentQueue = loadOfflineQueue();
      const nextItem = currentQueue.find((entry) => !attemptedInPass.has(entry.id));
      if (!nextItem) break;

      attemptedInPass.add(nextItem.id);

      try {
        await executor(nextItem);
        const latest = loadOfflineQueue();
        const withoutDone = latest.filter((entry) => entry.id !== nextItem.id);
        if (withoutDone.length !== latest.length) {
          saveOfflineQueue(withoutDone);
        }
        processed += 1;
      } catch (err) {
        const errorMsg = extractErrorMessage(err);
        const networkFailure = isLikelyNetworkError(err);
        const latest = loadOfflineQueue();
        const idx = latest.findIndex((entry) => entry.id === nextItem.id);

        if (networkFailure) {
          if (idx >= 0) {
            latest[idx] = {
              ...latest[idx],
              attempts: latest[idx].attempts + 1,
              lastError: errorMsg,
            };
            saveOfflineQueue(latest);
          }
          failed += 1;
          stoppedOnNetworkError = true;
          break;
        }

        // Erreur métier (ex. RLS, session verrouillée, doublon irrécupérable)
        if (idx >= 0) {
          const nextAttempts = latest[idx].attempts + 1;
          if (nextAttempts >= MAX_OFFLINE_ATTEMPTS) {
            latest.splice(idx, 1);
            saveOfflineQueue(latest);
            dropped += 1;
          } else {
            latest[idx] = {
              ...latest[idx],
              attempts: nextAttempts,
              lastError: errorMsg,
            };
            saveOfflineQueue(latest);
            failed += 1;
          }
        }
      }
    }

    return {
      processed,
      failed,
      dropped,
      remaining: loadOfflineQueue().length,
      stoppedOnNetworkError,
    };
  } finally {
    isFlushingQueue = false;
  }
}

export function useOfflineQueueCount(sessionId?: string): number {
  const [count, setCount] = useState<number>(() => getOfflineQueueCount(sessionId));

  useEffect(() => {
    const sync = () => {
      setCount(getOfflineQueueCount(sessionId));
    };
    sync();

    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }

    window.addEventListener(OFFLINE_QUEUE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(OFFLINE_QUEUE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [sessionId]);

  return count;
}
