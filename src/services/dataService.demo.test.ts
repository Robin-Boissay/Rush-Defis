import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeStandings, getActiveLogs } from '../lib/stats';
import { dataService } from './dataService';
import { resetDemoDb } from './demoStore';
import { REALTIME_DEBOUNCE_MS } from './repositories/helpers';

type EventListenerFn = (event: unknown) => void;

function createEventHub() {
  const listeners = new Map<string, Set<EventListenerFn>>();
  return {
    addEventListener(type: string, listener: EventListenerFn) {
      let bucket = listeners.get(type);
      if (!bucket) {
        bucket = new Set();
        listeners.set(type, bucket);
      }
      bucket.add(listener);
    },
    removeEventListener(type: string, listener: EventListenerFn) {
      listeners.get(type)?.delete(listener);
    },
    dispatchEvent(event: { type: string }) {
      const bucket = listeners.get(event.type);
      if (!bucket) return true;
      for (const fn of Array.from(bucket)) {
        fn(event);
      }
      return true;
    },
  };
}

let mockDocumentVisibilityState: DocumentVisibilityState = 'visible';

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

  const windowHub = createEventHub();
  Object.defineProperty(globalThis, 'window', {
    value: windowHub,
    configurable: true,
    writable: true,
  });

  mockDocumentVisibilityState = 'visible';
  const documentHub = createEventHub();
  Object.defineProperty(globalThis, 'document', {
    value: {
      ...documentHub,
      get visibilityState() {
        return mockDocumentVisibilityState;
      },
    },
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
}

describe('dataService (Demo Mode end-to-end)', () => {
  beforeEach(() => {
    installBrowserStorageMocks();
    resetDemoDb();
  });

  afterEach(() => {
    vi.useRealTimers();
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

  it('computes lightweight listSessionSummaries matching full bundles and ignoring soft-deleted logs', async () => {
    const profile = await dataService.getCurrentProfile();
    const [bundles, summaries] = await Promise.all([
      dataService.listMySessions(profile!.id),
      dataService.listSessionSummaries(profile!.id),
    ]);

    expect(summaries).toHaveLength(bundles.length);

    for (let i = 0; i < bundles.length; i += 1) {
      const bundle = bundles[i];
      const summary = summaries[i];
      const standings = computeStandings(bundle);
      const activeLogs = getActiveLogs(bundle.logs);
      const expectedPhotos = activeLogs.filter((l) => Boolean(l.photo_path || l.photo_url)).length;

      expect(summary.session.id).toBe(bundle.session.id);
      expect(summary.participants).toHaveLength(bundle.participants.length);
      expect(summary.overallCompletionPct).toBe(standings.overallCompletionPct);
      expect(summary.completedChallengesCount).toBe(standings.completedChallengesCount);
      expect(summary.totalChallengeInstances).toBe(standings.totalChallengeInstances);
      expect(summary.challengesCount).toBe(bundle.challenges.length);
      expect(summary.challengeTitles).toEqual(bundle.challenges.map((c) => c.title));
      expect(summary.photoCount).toBe(expectedPhotos);
    }

    const liveSummary = summaries.find((s) => s.session.id === 'demo-session-live');
    expect(liveSummary).toBeDefined();
    expect(liveSummary!.activePhotoChallenges).toHaveLength(1);
    const photoChallengeId = liveSummary!.activePhotoChallenges[0].id;
    expect(liveSummary!.filledPhotoSlotsByChallenge[photoChallengeId]).toEqual([1, 2, 3]);
    expect(liveSummary!.photoCount).toBe(3);

    // Soft-delete slot 3 photo log -> photoCount & filledPhotoSlotsByChallenge must exclude it
    await dataService.undoProgressLog('log-7');
    const refreshedSummaries = await dataService.listSessionSummaries(profile!.id);
    const refreshedLive = refreshedSummaries.find((s) => s.session.id === 'demo-session-live');
    expect(refreshedLive!.photoCount).toBe(2);
    expect(refreshedLive!.filledPhotoSlotsByChallenge[photoChallengeId]).toEqual([1, 2]);
  });

  it('debounces burst updates in subscribeSession, resyncs on visibilitychange/online, and cleans up on unsubscribe', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();

    const unsubscribe = dataService.subscribeSession('demo-session-live', onChange);

    // Rafale de 5 événements rapprochés -> 1 seul callback après debounce
    for (let i = 0; i < 5; i += 1) {
      window.dispatchEvent(new CustomEvent('rush-defis-demo-update'));
      vi.advanceTimersByTime(50);
    }
    expect(onChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS);
    expect(onChange).toHaveBeenCalledTimes(1);

    // visibilitychange en mode 'hidden' ne doit PAS déclencher de resync
    mockDocumentVisibilityState = 'hidden';
    document.dispatchEvent(new CustomEvent('visibilitychange'));
    vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS + 50);
    expect(onChange).toHaveBeenCalledTimes(1);

    // visibilitychange en mode 'visible' déclenche un resync
    mockDocumentVisibilityState = 'visible';
    document.dispatchEvent(new CustomEvent('visibilitychange'));
    vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS);
    expect(onChange).toHaveBeenCalledTimes(2);

    // Retour réseau ('online') déclenche un resync
    window.dispatchEvent(new CustomEvent('online'));
    vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS);
    expect(onChange).toHaveBeenCalledTimes(3);

    // Nettoyage : un événement programmé puis annulé par unsubscribe ne doit jamais se déclencher
    window.dispatchEvent(new CustomEvent('rush-defis-demo-update'));
    unsubscribe();
    vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS + 50);
    expect(onChange).toHaveBeenCalledTimes(3);

    // Plus aucun listener actif après unsubscribe
    document.dispatchEvent(new CustomEvent('visibilitychange'));
    window.dispatchEvent(new CustomEvent('online'));
    window.dispatchEvent(new CustomEvent('rush-defis-demo-update'));
    vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS + 50);
    expect(onChange).toHaveBeenCalledTimes(3);
  });
});
