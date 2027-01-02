import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeLivePresenceStopwatchSeconds,
  parseSupabasePresenceState,
  sortPresenceMembers,
  subscribeSessionPresence,
  type ActiveStopwatchPresence,
  type SessionPresenceMember,
} from './presence';

function installMockLocalStorage() {
  const store = new Map<string, string>();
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

  return store;
}

describe('presence pure helpers', () => {
  describe('parseSupabasePresenceState', () => {
    it('retourne un tableau vide pour un état null, undefined ou vide', () => {
      expect(parseSupabasePresenceState(null)).toEqual([]);
      expect(parseSupabasePresenceState(undefined)).toEqual([]);
      expect(parseSupabasePresenceState({})).toEqual([]);
    });

    it('parse correctement plusieurs joueurs et leurs chronos actifs', () => {
      const state: Record<string, ReadonlyArray<unknown>> = {
        'user-1': [
          {
            presence_ref: 'ref-1',
            userId: 'user-1',
            displayName: 'Alex',
            avatarUrl: 'https://example.com/alex.png',
            onlineAt: '2026-06-01T10:00:00.000Z',
            activeStopwatch: null,
          },
        ],
        'user-2': [
          {
            presence_ref: 'ref-2',
            // userId omis -> fallback sur la clé de présence
            displayName: 'Lucas',
            avatarUrl: null,
            onlineAt: '2026-06-01T10:01:00.000Z',
            activeStopwatch: {
              challengeId: 'ch-gainage',
              challengeTitle: 'Gainage',
              startedAtMs: 1_700_000_000_000,
              baseSeconds: 30,
            },
          },
        ],
      };

      const members = parseSupabasePresenceState(state);
      expect(members).toHaveLength(2);
      expect(members).toContainEqual({
        userId: 'user-1',
        displayName: 'Alex',
        avatarUrl: 'https://example.com/alex.png',
        onlineAt: '2026-06-01T10:00:00.000Z',
        activeStopwatch: null,
      });
      expect(members).toContainEqual({
        userId: 'user-2',
        displayName: 'Lucas',
        avatarUrl: null,
        onlineAt: '2026-06-01T10:01:00.000Z',
        activeStopwatch: {
          challengeId: 'ch-gainage',
          challengeTitle: 'Gainage',
          startedAtMs: 1_700_000_000_000,
          baseSeconds: 30,
        },
      });
    });

    it('déduplique les onglets multiples en privilégiant le chrono actif puis la présence la plus récente', () => {
      const state: Record<string, ReadonlyArray<unknown>> = {
        'user-lucas': [
          {
            userId: 'user-lucas',
            displayName: 'Lucas',
            avatarUrl: null,
            onlineAt: '2026-06-01T10:05:00.000Z',
            activeStopwatch: null,
          },
          {
            userId: 'user-lucas',
            displayName: 'Lucas',
            avatarUrl: null,
            onlineAt: '2026-06-01T10:02:00.000Z',
            activeStopwatch: {
              challengeId: 'ch-1',
              challengeTitle: 'Gainage',
              startedAtMs: 1000,
              baseSeconds: 10,
            },
          },
        ],
        'user-emma': [
          {
            userId: 'user-emma',
            displayName: 'Emma',
            avatarUrl: null,
            onlineAt: '2026-06-01T09:00:00.000Z',
            activeStopwatch: null,
          },
          {
            userId: 'user-emma',
            displayName: 'Emma',
            avatarUrl: 'https://example.com/emma.png',
            onlineAt: '2026-06-01T10:30:00.000Z',
            activeStopwatch: null,
          },
        ],
      };

      const members = parseSupabasePresenceState(state);
      expect(members).toHaveLength(2);
      const lucas = members.find((m) => m.userId === 'user-lucas');
      const emma = members.find((m) => m.userId === 'user-emma');
      expect(lucas?.activeStopwatch?.challengeId).toBe('ch-1');
      expect(emma?.onlineAt).toBe('2026-06-01T10:30:00.000Z');
      expect(emma?.avatarUrl).toBe('https://example.com/emma.png');
    });

    it('filtre les entrées malformées et nettoie les chronos invalides', () => {
      const state: Record<string, ReadonlyArray<unknown>> = {
        invalid: [null, 'string', { userId: 'u-noname' }],
        'user-3': [
          {
            userId: 'user-3',
            displayName: 'Hugo',
            avatarUrl: 123,
            onlineAt: '2026-06-01T10:00:00.000Z',
            activeStopwatch: {
              challengeId: 'ch-1',
              challengeTitle: 'Chaise',
              startedAtMs: Number.NaN,
              baseSeconds: -5,
            },
          },
        ],
      };

      const members = parseSupabasePresenceState(state);
      expect(members).toEqual([
        {
          userId: 'user-3',
          displayName: 'Hugo',
          avatarUrl: null,
          onlineAt: '2026-06-01T10:00:00.000Z',
          activeStopwatch: null,
        },
      ]);
    });
  });

  describe('computeLivePresenceStopwatchSeconds', () => {
    it('retourne 0 pour null ou undefined', () => {
      expect(computeLivePresenceStopwatchSeconds(null, 10_000)).toBe(0);
      expect(computeLivePresenceStopwatchSeconds(undefined, 10_000)).toBe(0);
    });

    it('calcule correctement baseSeconds + temps écoulé arrondi à l’entier inférieur', () => {
      const sw: ActiveStopwatchPresence = {
        challengeId: 'ch-1',
        challengeTitle: 'Gainage',
        startedAtMs: 10_000,
        baseSeconds: 30,
      };
      // +42.9s -> 30 + 42.9 = 72.9 -> 72s (01:12)
      expect(computeLivePresenceStopwatchSeconds(sw, 52_900)).toBe(72);
    });

    it('gère le décalage d’horloge négatif sans descendre sous baseSeconds', () => {
      const sw: ActiveStopwatchPresence = {
        challengeId: 'ch-1',
        challengeTitle: 'Gainage',
        startedAtMs: 50_000,
        baseSeconds: 45,
      };
      expect(computeLivePresenceStopwatchSeconds(sw, 40_000)).toBe(45);
    });
  });

  describe('sortPresenceMembers', () => {
    it('place l’utilisateur courant en premier, puis les chronos actifs, puis par ordre alphabétique FR sans muter l’entrée', () => {
      const members: SessionPresenceMember[] = [
        {
          userId: 'u-hugo',
          displayName: 'Hugo',
          avatarUrl: null,
          onlineAt: '2026-06-01T10:00:00.000Z',
          activeStopwatch: null,
        },
        {
          userId: 'u-emma',
          displayName: 'Emma',
          avatarUrl: null,
          onlineAt: '2026-06-01T10:00:00.000Z',
          activeStopwatch: null,
        },
        {
          userId: 'u-lucas',
          displayName: 'Lucas',
          avatarUrl: null,
          onlineAt: '2026-06-01T10:00:00.000Z',
          activeStopwatch: {
            challengeId: 'ch-1',
            challengeTitle: 'Gainage',
            startedAtMs: 1000,
            baseSeconds: 10,
          },
        },
        {
          userId: 'u-me',
          displayName: 'Alex (Toi)',
          avatarUrl: null,
          onlineAt: '2026-06-01T10:00:00.000Z',
          activeStopwatch: null,
        },
        {
          userId: 'u-chloe',
          displayName: 'Chloé',
          avatarUrl: null,
          onlineAt: '2026-06-01T10:00:00.000Z',
          activeStopwatch: {
            challengeId: 'ch-2',
            challengeTitle: 'Chaise',
            startedAtMs: 2000,
            baseSeconds: 0,
          },
        },
      ];

      const originalOrder = members.map((m) => m.userId);
      const sorted = sortPresenceMembers(members, 'u-me');

      expect(members.map((m) => m.userId)).toEqual(originalOrder);
      expect(sorted.map((m) => m.userId)).toEqual([
        'u-me',
        'u-chloe',
        'u-lucas',
        'u-emma',
        'u-hugo',
      ]);
    });
  });
});

describe('subscribeSessionPresence (Mode Démo)', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMockLocalStorage();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('simule soi-même + 2 coéquipiers sur une session démo active sans écrire dans localStorage', () => {
    const demoSnapshot = JSON.stringify({
      profiles: [
        { id: 'demo-me', display_name: 'Alex (Toi)', avatar_url: null },
        { id: 'demo-lucas', display_name: 'Lucas', avatar_url: null },
        { id: 'demo-emma', display_name: 'Emma', avatar_url: null },
        { id: 'demo-hugo', display_name: 'Hugo', avatar_url: null },
      ],
      sessions: [{ id: 's-active', status: 'active' }],
      participants: [
        { id: 'p1', session_id: 's-active', user_id: 'demo-me' },
        { id: 'p2', session_id: 's-active', user_id: 'demo-lucas' },
        { id: 'p3', session_id: 's-active', user_id: 'demo-emma' },
        { id: 'p4', session_id: 's-active', user_id: 'demo-hugo' },
      ],
      challenges: [
        { id: 'ch-timer', session_id: 's-active', title: '15 min gainage', type: 'timer' },
      ],
    });
    store.set('rush_defis_demo_db_v1', demoSnapshot);

    const setItemSpy = vi.spyOn(localStorage, 'setItem');
    const synced: SessionPresenceMember[][] = [];

    const handle = subscribeSessionPresence({
      sessionId: 's-active',
      self: {
        userId: 'demo-me',
        displayName: 'Alex (Toi)',
        avatarUrl: null,
        activeStopwatch: null,
      },
      onSync: (members) => synced.push(members),
    });

    expect(setItemSpy).not.toHaveBeenCalled();
    expect(synced).toHaveLength(1);
    expect(synced[0]).toHaveLength(3); // soi-même + max 2 pairs démo
    expect(synced[0][0].userId).toBe('demo-me');

    const lucas = synced[0].find((m) => m.userId === 'demo-lucas');
    expect(lucas?.activeStopwatch?.challengeId).toBe('ch-timer');
    expect(lucas?.activeStopwatch?.challengeTitle).toBe('15 min gainage');

    // Mise à jour du chrono de soi-même en direct
    const mySw: ActiveStopwatchPresence = {
      challengeId: 'ch-timer',
      challengeTitle: '15 min gainage',
      startedAtMs: Date.now(),
      baseSeconds: 15,
    };
    handle.updateStopwatch(mySw);
    expect(synced).toHaveLength(2);
    expect(synced[1][0].activeStopwatch).toEqual(mySw);

    // Arrêt du chrono de soi-même
    handle.updateStopwatch(null);
    expect(synced).toHaveLength(3);
    expect(synced[2][0].activeStopwatch).toBeNull();

    // Après unsubscribe, plus aucun appel onSync
    handle.unsubscribe();
    handle.updateStopwatch(mySw);
    expect(synced).toHaveLength(3);
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it('ne simule pas de chrono actif sur une session en attente et n’ajoute pas de pairs sur une session terminée', () => {
    store.set(
      'rush_defis_demo_db_v1',
      JSON.stringify({
        profiles: [
          { id: 'demo-me', display_name: 'Alex', avatar_url: null },
          { id: 'demo-lucas', display_name: 'Lucas', avatar_url: null },
        ],
        sessions: [
          { id: 's-waiting', status: 'waiting' },
          { id: 's-completed', status: 'completed' },
        ],
        participants: [
          { id: 'p1', session_id: 's-waiting', user_id: 'demo-me' },
          { id: 'p2', session_id: 's-waiting', user_id: 'demo-lucas' },
          { id: 'p3', session_id: 's-completed', user_id: 'demo-me' },
          { id: 'p4', session_id: 's-completed', user_id: 'demo-lucas' },
        ],
        challenges: [{ id: 'ch-w', session_id: 's-waiting', title: 'Gainage', type: 'timer' }],
      }),
    );

    const waitingSync: SessionPresenceMember[][] = [];
    const h1 = subscribeSessionPresence({
      sessionId: 's-waiting',
      self: { userId: 'demo-me', displayName: 'Alex', avatarUrl: null, activeStopwatch: null },
      onSync: (m) => waitingSync.push(m),
    });
    expect(waitingSync[0]).toHaveLength(2);
    expect(waitingSync[0].every((m) => m.activeStopwatch === null)).toBe(true);
    h1.unsubscribe();

    const completedSync: SessionPresenceMember[][] = [];
    const h2 = subscribeSessionPresence({
      sessionId: 's-completed',
      self: { userId: 'demo-me', displayName: 'Alex', avatarUrl: null, activeStopwatch: null },
      onSync: (m) => completedSync.push(m),
    });
    expect(completedSync[0]).toHaveLength(1);
    expect(completedSync[0][0].userId).toBe('demo-me');
    h2.unsubscribe();
  });
});

describe('subscribeSessionPresence (Supabase Realtime)', () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('./supabase');
    vi.restoreAllMocks();
  });

  it('utilise le channel Supabase Realtime Presence, tracke le chrono et nettoie au unsubscribe', async () => {
    const handlers: Record<string, () => void> = {};
    const subscribeRef: { cb: ((status: string) => void) | null } = { cb: null };
    const trackMock = vi.fn().mockResolvedValue('ok');
    const untrackMock = vi.fn().mockResolvedValue('ok');
    const presenceStateMock = vi.fn().mockReturnValue({
      'u-me': [
        {
          userId: 'u-me',
          displayName: 'Alex',
          avatarUrl: null,
          onlineAt: '2026-06-01T10:00:00.000Z',
          activeStopwatch: null,
        },
      ],
      'u-lucas': [
        {
          userId: 'u-lucas',
          displayName: 'Lucas',
          avatarUrl: null,
          onlineAt: '2026-06-01T10:01:00.000Z',
          activeStopwatch: {
            challengeId: 'ch-1',
            challengeTitle: 'Gainage',
            startedAtMs: 1_700_000_000_000,
            baseSeconds: 20,
          },
        },
      ],
    });

    const fakeChannel = {
      on: vi.fn((_type: string, filter: { event: string }, cb: () => void) => {
        handlers[filter.event] = cb;
        return fakeChannel;
      }),
      subscribe: vi.fn((cb: (status: string) => void) => {
        subscribeRef.cb = cb;
        return fakeChannel;
      }),
      track: trackMock,
      untrack: untrackMock,
      presenceState: presenceStateMock,
    };

    const channelMock = vi.fn().mockReturnValue(fakeChannel);
    const removeChannelMock = vi.fn().mockResolvedValue('ok');

    vi.resetModules();
    vi.doMock('./supabase', () => ({
      isSupabaseConfigured: true,
      supabase: {
        channel: channelMock,
        removeChannel: removeChannelMock,
      },
    }));

    const { subscribeSessionPresence: subscribeWithSupabase } = await import('./presence');

    const synced: SessionPresenceMember[][] = [];
    const handle = subscribeWithSupabase({
      sessionId: 'sess-42',
      self: {
        userId: 'u-me',
        displayName: 'Alex',
        avatarUrl: null,
        activeStopwatch: null,
      },
      onSync: (members) => synced.push(members),
    });

    expect(channelMock).toHaveBeenCalledWith('presence-session-sess-42', {
      config: { presence: { key: 'u-me' } },
    });

    // Mise à jour avant SUBSCRIBED : mémorisée puis envoyée dès SUBSCRIBED
    const sw: ActiveStopwatchPresence = {
      challengeId: 'ch-9',
      challengeTitle: 'Chaise',
      startedAtMs: 5_000,
      baseSeconds: 0,
    };
    handle.updateStopwatch(sw);
    expect(trackMock).not.toHaveBeenCalled();

    subscribeRef.cb?.('SUBSCRIBED');
    expect(trackMock).toHaveBeenCalledTimes(1);
    expect(trackMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        userId: 'u-me',
        displayName: 'Alex',
        activeStopwatch: sw,
      }),
    );

    // Nouvelle mise à jour après SUBSCRIBED -> appelle track immédiatement
    handle.updateStopwatch(null);
    expect(trackMock).toHaveBeenCalledTimes(2);
    expect(trackMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        userId: 'u-me',
        activeStopwatch: null,
      }),
    );

    // Événement sync -> parse et trie les membres
    handlers.sync?.();
    expect(synced).toHaveLength(1);
    expect(synced[0].map((m) => m.userId)).toEqual(['u-me', 'u-lucas']);

    // Unsubscribe -> untrack + removeChannel
    handle.unsubscribe();
    expect(untrackMock).toHaveBeenCalledTimes(1);
    expect(removeChannelMock).toHaveBeenCalledWith(fakeChannel);
  });
});
