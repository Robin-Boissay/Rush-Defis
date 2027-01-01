import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearOfflineQueue,
  enqueueOfflineAction,
  flushOfflineQueue,
  getOfflineQueueCount,
  isLikelyNetworkError,
  loadOfflineQueue,
  MAX_OFFLINE_ATTEMPTS,
  OFFLINE_QUEUE_EVENT,
  OFFLINE_QUEUE_STORAGE_KEY,
  removeOfflineAction,
} from './offlineQueue';

function installBrowserMocks(initialOnline = true) {
  const store = new Map<string, string>();
  const dispatchedEvents: Array<{ type: string; detail?: unknown }> = [];

  const storageMock: Storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: storageMock,
    configurable: true,
    writable: true,
  });

  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const windowMock = {
    dispatchEvent: (event: Event & { detail?: unknown }) => {
      dispatchedEvents.push({ type: event.type, detail: event.detail });
      const set = listeners.get(event.type);
      if (set) {
        for (const fn of set) {
          if (typeof fn === 'function') fn(event);
          else fn.handleEvent(event);
        }
      }
      return true;
    },
    addEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
      const set = listeners.get(type) ?? new Set();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
      listeners.get(type)?.delete(fn);
    },
  };

  Object.defineProperty(globalThis, 'window', {
    value: windowMock,
    configurable: true,
    writable: true,
  });

  Object.defineProperty(globalThis, 'navigator', {
    value: { onLine: initialOnline },
    configurable: true,
    writable: true,
  });

  if (typeof globalThis.CustomEvent === 'undefined') {
    class MockCustomEvent<T = unknown> {
      type: string;
      detail?: T;
      constructor(type: string, init?: { detail?: T }) {
        this.type = type;
        this.detail = init?.detail;
      }
    }
    Object.defineProperty(globalThis, 'CustomEvent', {
      value: MockCustomEvent,
      configurable: true,
      writable: true,
    });
  }

  return { store, dispatchedEvents };
}

describe('offlineQueue', () => {
  let dispatchedEvents: Array<{ type: string; detail?: unknown }>;

  beforeEach(() => {
    const mocks = installBrowserMocks(true);
    dispatchedEvents = mocks.dispatchedEvents;
    clearOfflineQueue();
    dispatchedEvents.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('persistence & CRUD helpers', () => {
    it('retourne une file vide si localStorage est vide ou corrompu', () => {
      expect(loadOfflineQueue()).toEqual([]);

      localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, '{not-json');
      expect(loadOfflineQueue()).toEqual([]);

      localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify({ notAnArray: true }));
      expect(loadOfflineQueue()).toEqual([]);
    });

    it('ignore les entrées malformées et conserve les actions valides', () => {
      localStorage.setItem(
        OFFLINE_QUEUE_STORAGE_KEY,
        JSON.stringify([
          null,
          { id: 'bad-1', type: 'unknown', sessionId: 's1' },
          {
            id: 'bad-2',
            type: 'add_log',
            sessionId: 's1',
            challengeId: 'c1',
            userId: 'u1',
            deltaValue: 'NaN',
          },
          {
            id: 'ok-1',
            type: 'undo_log',
            sessionId: 's1',
            logId: 'log-42',
            createdAt: '2026-01-01T10:00:00.000Z',
            attempts: 2,
          },
          {
            id: 'bad-emoji',
            type: 'toggle_reaction',
            sessionId: 's1',
            logId: 'log-42',
            userId: 'u1',
            emoji: '💩',
          },
        ]),
      );

      const loaded = loadOfflineQueue();
      expect(loaded).toHaveLength(1);
      expect(loaded[0]).toMatchObject({
        id: 'ok-1',
        type: 'undo_log',
        sessionId: 's1',
        logId: 'log-42',
        attempts: 2,
      });
    });

    it('empile add_log, undo_log et toggle_reaction en ordre FIFO et émet un CustomEvent', () => {
      const a1 = enqueueOfflineAction({
        type: 'add_log',
        sessionId: 's1',
        challengeId: 'c1',
        userId: 'u1',
        deltaValue: 25,
        slotIndex: null,
        note: 'Série rapide',
      });
      const a2 = enqueueOfflineAction({
        type: 'undo_log',
        sessionId: 's1',
        logId: 'log-9',
      });
      const a3 = enqueueOfflineAction({
        type: 'toggle_reaction',
        sessionId: 's2',
        logId: 'log-10',
        userId: 'u1',
        emoji: '🔥',
      });

      const queue = loadOfflineQueue();
      expect(queue.map((i) => i.id)).toEqual([a1.id, a2.id, a3.id]);
      expect(queue[0]).toMatchObject({
        type: 'add_log',
        deltaValue: 25,
        note: 'Série rapide',
        attempts: 0,
      });
      expect(getOfflineQueueCount()).toBe(3);
      expect(getOfflineQueueCount('s1')).toBe(2);
      expect(getOfflineQueueCount('s2')).toBe(1);
      expect(getOfflineQueueCount('s3')).toBe(0);

      const queueEvents = dispatchedEvents.filter((e) => e.type === OFFLINE_QUEUE_EVENT);
      expect(queueEvents).toHaveLength(3);
    });

    it('supprime une action par id et vide par session ou globalement', () => {
      const a1 = enqueueOfflineAction({
        type: 'undo_log',
        sessionId: 's1',
        logId: 'log-1',
      });
      enqueueOfflineAction({
        type: 'undo_log',
        sessionId: 's1',
        logId: 'log-2',
      });
      enqueueOfflineAction({
        type: 'undo_log',
        sessionId: 's2',
        logId: 'log-3',
      });

      expect(removeOfflineAction('unknown-id')).toBe(false);
      expect(removeOfflineAction(a1.id)).toBe(true);
      expect(getOfflineQueueCount('s1')).toBe(1);

      clearOfflineQueue('s1');
      expect(getOfflineQueueCount('s1')).toBe(0);
      expect(getOfflineQueueCount('s2')).toBe(1);

      clearOfflineQueue();
      expect(getOfflineQueueCount()).toBe(0);
      expect(localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY)).toBeNull();
    });
  });

  describe('isLikelyNetworkError', () => {
    it('détecte navigator.onLine === false', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: { onLine: false },
        configurable: true,
        writable: true,
      });
      expect(isLikelyNetworkError(new Error('Erreur quelconque'))).toBe(true);
      expect(isLikelyNetworkError(null)).toBe(true);
    });

    it('détecte Failed to fetch, Load failed, NetworkError, AbortError et timeout', () => {
      expect(isLikelyNetworkError(new TypeError('Failed to fetch'))).toBe(true);
      expect(isLikelyNetworkError(new TypeError('Load failed'))).toBe(true);
      expect(
        isLikelyNetworkError(new TypeError('NetworkError when attempting to fetch resource.')),
      ).toBe(true);
      expect(isLikelyNetworkError(new Error('Request timed out after 10s'))).toBe(true);
      expect(
        isLikelyNetworkError({ name: 'AbortError', message: 'The operation was aborted' }),
      ).toBe(true);
      expect(isLikelyNetworkError({ code: 'ETIMEDOUT', message: 'connect ETIMEDOUT' })).toBe(true);
      expect(isLikelyNetworkError({ status: 0, message: 'Unknown' })).toBe(true);
      expect(isLikelyNetworkError({ status: 408, message: 'Request Timeout' })).toBe(true);
      expect(isLikelyNetworkError('net::ERR_INTERNET_DISCONNECTED')).toBe(true);
    });

    it('ne classe pas les erreurs métier ou RLS comme erreurs réseau', () => {
      expect(
        isLikelyNetworkError(
          new Error('La session doit être lancée pour enregistrer une progression.'),
        ),
      ).toBe(false);
      expect(
        isLikelyNetworkError({
          code: '42501',
          status: 403,
          message: 'new row violates row-level security policy',
        }),
      ).toBe(false);
      expect(isLikelyNetworkError({ code: '23505', status: 409, message: 'duplicate key' })).toBe(
        false,
      );
      expect(isLikelyNetworkError(null)).toBe(false);
      expect(isLikelyNetworkError(undefined)).toBe(false);
    });
  });

  describe('flushOfflineQueue', () => {
    it('dépile toutes les actions dans l’ordre FIFO et émet les événements de mise à jour', async () => {
      const a1 = enqueueOfflineAction({
        type: 'add_log',
        sessionId: 's1',
        challengeId: 'c1',
        userId: 'u1',
        deltaValue: 10,
      });
      const a2 = enqueueOfflineAction({
        type: 'toggle_reaction',
        sessionId: 's1',
        logId: 'log-1',
        userId: 'u1',
        emoji: '💪',
      });
      const a3 = enqueueOfflineAction({
        type: 'undo_log',
        sessionId: 's1',
        logId: 'log-2',
      });

      dispatchedEvents.length = 0;
      const executedIds: string[] = [];

      const res = await flushOfflineQueue(async (item) => {
        executedIds.push(item.id);
      });

      expect(executedIds).toEqual([a1.id, a2.id, a3.id]);
      expect(res).toEqual({
        processed: 3,
        failed: 0,
        dropped: 0,
        remaining: 0,
        stoppedOnNetworkError: false,
      });
      expect(loadOfflineQueue()).toEqual([]);
      expect(dispatchedEvents.filter((e) => e.type === OFFLINE_QUEUE_EVENT)).toHaveLength(3);
    });

    it('empêche les exécutions concurrentes grâce au verrou anti-concurrence', async () => {
      enqueueOfflineAction({
        type: 'add_log',
        sessionId: 's1',
        challengeId: 'c1',
        userId: 'u1',
        deltaValue: 5,
      });

      let releaseFirst!: () => void;
      const executor = vi.fn(
        () =>
          new Promise<void>((resolve) => {
            releaseFirst = resolve;
          }),
      );

      const firstPromise = flushOfflineQueue(executor);
      const secondPromise = flushOfflineQueue(executor);

      const secondResult = await secondPromise;
      expect(secondResult.skippedDueToLock).toBe(true);
      expect(secondResult.processed).toBe(0);

      releaseFirst();
      const firstResult = await firstPromise;
      expect(firstResult.processed).toBe(1);
      expect(firstResult.remaining).toBe(0);
      expect(executor).toHaveBeenCalledTimes(1);
    });

    it('s’arrête immédiatement sur erreur réseau, incrémente attempts et ne droppe pas les actions', async () => {
      const a1 = enqueueOfflineAction({
        type: 'add_log',
        sessionId: 's1',
        challengeId: 'c1',
        userId: 'u1',
        deltaValue: 15,
      });
      const a2 = enqueueOfflineAction({
        type: 'undo_log',
        sessionId: 's1',
        logId: 'log-9',
      });

      const networkError = new TypeError('Failed to fetch');
      const executor = vi.fn().mockRejectedValue(networkError);

      // Même après 6 tentatives réseau, les items restent dans la file en ordre FIFO
      for (let attempt = 1; attempt <= MAX_OFFLINE_ATTEMPTS + 1; attempt += 1) {
        const res = await flushOfflineQueue(executor);
        expect(res).toEqual({
          processed: 0,
          failed: 1,
          dropped: 0,
          remaining: 2,
          stoppedOnNetworkError: true,
        });
      }

      // L'exécuteur n'a jamais tenté a2 car a1 bloquait sur erreur réseau
      expect(executor).toHaveBeenCalledTimes(MAX_OFFLINE_ATTEMPTS + 1);
      const remaining = loadOfflineQueue();
      expect(remaining.map((i) => i.id)).toEqual([a1.id, a2.id]);
      expect(remaining[0].attempts).toBe(MAX_OFFLINE_ATTEMPTS + 1);
      expect(remaining[0].lastError).toBe('Failed to fetch');
      expect(remaining[1].attempts).toBe(0);
    });

    it('court-circuite proprement si navigator.onLine est false', async () => {
      enqueueOfflineAction({
        type: 'undo_log',
        sessionId: 's1',
        logId: 'log-1',
      });

      Object.defineProperty(globalThis, 'navigator', {
        value: { onLine: false },
        configurable: true,
        writable: true,
      });

      const executor = vi.fn();
      const res = await flushOfflineQueue(executor);
      expect(executor).not.toHaveBeenCalled();
      expect(res).toEqual({
        processed: 0,
        failed: 0,
        dropped: 0,
        remaining: 1,
        stoppedOnNetworkError: true,
      });
    });

    it('incrémente attempts sur échec métier puis supprime définitivement après 5 tentatives', async () => {
      const badItem = enqueueOfflineAction({
        type: 'add_log',
        sessionId: 's1',
        challengeId: 'c-bad',
        userId: 'u1',
        deltaValue: 10,
      });
      const goodItem = enqueueOfflineAction({
        type: 'toggle_reaction',
        sessionId: 's1',
        logId: 'log-ok',
        userId: 'u1',
        emoji: '👏',
      });

      const executor = vi.fn(async (item: { id: string }) => {
        if (item.id === badItem.id) {
          throw new Error('La session doit être lancée pour enregistrer une progression.');
        }
      });

      // 1re passe : badItem échoue (attempts=1), goodItem passe quand même !
      const firstPass = await flushOfflineQueue(executor);
      expect(firstPass).toEqual({
        processed: 1,
        failed: 1,
        dropped: 0,
        remaining: 1,
        stoppedOnNetworkError: false,
      });
      expect(loadOfflineQueue().map((i) => i.id)).toEqual([badItem.id]);
      expect(loadOfflineQueue()[0].attempts).toBe(1);
      expect(goodItem.id).not.toBe(badItem.id);

      // Passes 2, 3, 4 : badItem reste avec attempts = 2, 3, 4
      for (
        let expectedAttempts = 2;
        expectedAttempts < MAX_OFFLINE_ATTEMPTS;
        expectedAttempts += 1
      ) {
        const res = await flushOfflineQueue(executor);
        expect(res.dropped).toBe(0);
        expect(res.failed).toBe(1);
        expect(res.remaining).toBe(1);
        expect(loadOfflineQueue()[0].attempts).toBe(expectedAttempts);
      }

      // 5e passe : badItem est définitivement supprimé (dropped = 1)
      const fifthPass = await flushOfflineQueue(executor);
      expect(fifthPass).toEqual({
        processed: 0,
        failed: 0,
        dropped: 1,
        remaining: 0,
        stoppedOnNetworkError: false,
      });
      expect(loadOfflineQueue()).toEqual([]);
    });

    it('conserve les actions empilées pendant un flush asynchrone', async () => {
      const a1 = enqueueOfflineAction({
        type: 'undo_log',
        sessionId: 's1',
        logId: 'log-1',
      });

      const executed: string[] = [];
      let midAddedId = '';

      const res = await flushOfflineQueue(async (item) => {
        executed.push(item.id);
        if (item.id === a1.id) {
          const added = enqueueOfflineAction({
            type: 'undo_log',
            sessionId: 's1',
            logId: 'log-2',
          });
          midAddedId = added.id;
        }
      });

      expect(executed).toEqual([a1.id, midAddedId]);
      expect(res.processed).toBe(2);
      expect(res.remaining).toBe(0);
    });
  });
});
