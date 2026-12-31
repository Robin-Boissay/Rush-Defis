import { beforeEach, describe, expect, it } from 'vitest';
import { dataService } from './dataService';
import { resetDemoDb } from './demoStore';

function installBrowserStorageMocks() {
  const store = new Map<string, string>();
  const storageMock = {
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

  if (typeof globalThis.window === 'undefined') {
    Object.defineProperty(globalThis, 'window', {
      value: {
        dispatchEvent: () => true,
        addEventListener: () => {},
        removeEventListener: () => {},
      },
      configurable: true,
      writable: true,
    });
  }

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
}

describe('dataService (Demo Mode end-to-end)', () => {
  beforeEach(() => {
    installBrowserStorageMocks();
    resetDemoDb();
  });

  it('creates a session in waiting mode, blocks premature logging, then logs & undoes after start', async () => {
    const profile = await dataService.getCurrentProfile();
    expect(profile?.id).toBe('demo-user-me');

    const created = await dataService.createSession(profile!.id, {
      title: 'Test Marathon',
      mode: 'coop',
      duration_seconds: 3600,
      invited_friend_ids: ['demo-user-lucas'],
      challenges: [
        {
          title: '100 pompes',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 100,
          unit: 'pompes',
          quick_steps: [10, 25],
          points: 100,
          interval_minutes: null,
        },
      ],
    });

    expect(created.status).toBe('waiting');
    const waitingBundle = await dataService.getSessionBundle(created.id);
    expect(waitingBundle?.challenges).toHaveLength(1);
    expect(waitingBundle?.participants).toHaveLength(2);

    const challengeId = waitingBundle!.challenges[0].id;

    // Must block progress while waiting
    await expect(
      dataService.addProgressLog({
        sessionId: created.id,
        challengeId,
        userId: profile!.id,
        deltaValue: 10,
      }),
    ).rejects.toThrow(/lancée/i);

    // Start session and log progress
    await dataService.updateSessionStatus(created, 'start');
    const log = await dataService.addProgressLog({
      sessionId: created.id,
      challengeId,
      userId: profile!.id,
      deltaValue: 25,
      note: 'Première série',
    });
    expect(log.delta_value).toBe(25);
    expect(log.deleted_at).toBeNull();

    // Soft-delete Undo
    await dataService.undoProgressLog(log.id);
    const afterUndo = await dataService.getSessionBundle(created.id);
    const undone = afterUndo?.logs.find((l) => l.id === log.id);
    expect(undone?.deleted_at).not.toBeNull();
  });

  it('supports challenge live CRUD, reordering, templates, and duplication', async () => {
    const profile = await dataService.getCurrentProfile();
    const liveBundle = await dataService.getSessionBundle('demo-session-live');
    expect(liveBundle).not.toBeNull();

    const initialCount = liveBundle!.challenges.length;
    await dataService.addChallengeToSession(
      'demo-session-live',
      {
        title: '50 burpees',
        category: 'sport',
        scope: 'individual',
        type: 'counter',
        target_value: 50,
        unit: 'burpees',
        quick_steps: [5, 10],
        points: 100,
        interval_minutes: null,
      },
      initialCount,
    );

    const afterAdd = await dataService.getSessionBundle('demo-session-live');
    expect(afterAdd!.challenges).toHaveLength(initialCount + 1);
    const added = afterAdd!.challenges[afterAdd!.challenges.length - 1];

    await dataService.updateChallenge(added.id, {
      title: '60 burpees',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 60,
      unit: 'burpees',
      quick_steps: [10, 20],
      points: 120,
      interval_minutes: null,
    });

    const reorderedIds = [added.id, ...afterAdd!.challenges.slice(0, -1).map((c) => c.id)];
    await dataService.reorderChallenges('demo-session-live', reorderedIds);

    const afterReorder = await dataService.getSessionBundle('demo-session-live');
    expect(afterReorder!.challenges[0].title).toBe('60 burpees');

    // Templates & duplication
    await dataService.setSessionTemplate('demo-session-live', true);
    const templates = await dataService.listMyTemplates(profile!.id);
    expect(templates.some((t) => t.session.id === 'demo-session-live')).toBe(true);

    const duplicated = await dataService.duplicateSession('demo-session-live', profile!.id);
    expect(duplicated.status).toBe('waiting');
    expect(duplicated.id).not.toBe('demo-session-live');
  });

  it('handles profile updates and friendships lifecycle', async () => {
    const updated = await dataService.updateProfile('demo-user-me', 'Alex Pro');
    expect(updated.display_name).toBe('Alex Pro');

    // Accept pending request from Chloé (fr-4)
    await dataService.respondFriendRequest('fr-4', true);
    const list = await dataService.listFriendships('demo-user-me');
    const chloe = list.find((f) => f.id === 'fr-4');
    expect(chloe?.status).toBe('accepted');

    // Remove friendship
    await dataService.removeFriendship('fr-4');
    const afterRemove = await dataService.listFriendships('demo-user-me');
    expect(afterRemove.some((f) => f.id === 'fr-4')).toBe(false);
  });

  it('serves canonical exercises, auto-resolves exercise_id on create/update, and normalizes legacy localStorage', async () => {
    const catalog = await dataService.getExercises();
    expect(catalog.length).toBeGreaterThanOrEqual(12);
    expect(catalog.some((e) => e.id === 'pushups' && e.name === 'Pompes')).toBe(true);

    const profile = await dataService.getCurrentProfile();
    const created = await dataService.createSession(profile!.id, {
      title: 'Test Catalogue Sport',
      mode: 'coop',
      duration_seconds: 3600,
      invited_friend_ids: [],
      challenges: [
        {
          title: '100 push-ups',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 100,
          unit: 'reps',
          quick_steps: [10, 20],
          points: 100,
          interval_minutes: null,
        },
        {
          title: 'Escalade libre',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 10,
          unit: 'voies',
          quick_steps: [1, 2],
          points: 100,
          interval_minutes: null,
        },
      ],
    });

    const bundle = await dataService.getSessionBundle(created.id);
    expect(bundle?.challenges[0].exercise_id).toBe('pushups');
    expect(bundle?.challenges[1].exercise_id).toBeNull();

    // Simulate legacy localStorage entry missing exercise_id
    const raw = localStorage.getItem('rush_defis_demo_db_v1');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as { challenges: Record<string, unknown>[] };
    for (const ch of parsed.challenges) {
      delete ch.exercise_id;
    }
    localStorage.setItem('rush_defis_demo_db_v1', JSON.stringify(parsed));

    const reloaded = await dataService.getSessionBundle(created.id);
    expect(reloaded?.challenges.every((c) => c.exercise_id === null)).toBe(true);
  });

  it('auto-completes an active session idempotently and freezes elapsed time', async () => {
    const profile = await dataService.getCurrentProfile();
    const created = await dataService.createSession(profile!.id, {
      title: 'Rush Auto-Complete',
      mode: 'coop',
      duration_seconds: 3600,
      invited_friend_ids: [],
      challenges: [
        {
          title: 'Valider le défi',
          category: 'fun',
          scope: 'collective',
          type: 'boolean',
          target_value: 1,
          unit: '',
          quick_steps: [1],
          points: 100,
          interval_minutes: null,
        },
      ],
    });

    // En attente : aucune transition
    const waitingRes = await dataService.autoCompleteSession(created.id);
    expect(waitingRes.transitioned).toBe(false);
    expect(waitingRes.session.status).toBe('waiting');

    // Lancer la session puis déclencher autoCompleteSession
    await dataService.updateSessionStatus(created, 'start');
    const completedRes = await dataService.autoCompleteSession(created.id);
    expect(completedRes.transitioned).toBe(true);
    expect(completedRes.session.status).toBe('completed');
    expect(completedRes.session.ended_at).not.toBeNull();
    expect(completedRes.session.started_at).toBeNull();
    expect(completedRes.session.paused_at).toBeNull();

    // Idempotence : un second appel ne refait pas la transition et conserve ended_at
    const repeatRes = await dataService.autoCompleteSession(created.id);
    expect(repeatRes.transitioned).toBe(false);
    expect(repeatRes.session.status).toBe('completed');
    expect(repeatRes.session.ended_at).toBe(completedRes.session.ended_at);
  });

  it('joins sessions with short invite codes and stays backwards compatible with legacy RUSH- codes', async () => {
    const joinedShort = await dataService.joinSessionByCode('demo-user-chloe', '10h0');
    expect(joinedShort).toBe('demo-session-live');

    const joinedLegacy = await dataService.joinSessionByCode('demo-user-chloe', 'RUSH-10H0');
    expect(joinedLegacy).toBe('demo-session-live');

    const bundle = await dataService.getSessionBundle('demo-session-live');
    expect(bundle?.participants.some((p) => p.user_id === 'demo-user-chloe')).toBe(true);
  });
});
