import { describe, expect, it } from 'vitest';
import type { FeaturedHighlight, FriendAggregatedStats, SessionBundle } from '../types';
import { computeCareerAchievements } from './achievements';
import {
  MAX_FEATURED_HIGHLIGHTS,
  areHighlightListsEqual,
  buildSharedSessionsOverview,
  computeAchievementsFromAggregatedStats,
  computeFriendAggregatedStats,
  getDefaultFeaturedHighlights,
  getHighlightPickerOptions,
  reorderFeaturedHighlights,
  resolveFeaturedHighlights,
  sanitizeFeaturedHighlights,
  toggleFeaturedHighlight,
} from './profileHighlights';

const sampleStats: FriendAggregatedStats = {
  totalSessions: 14,
  completedSessions: 12,
  groupSessionsCount: 10,
  totalHoursPlayed: 110.5,
  avgCompletionPct: 88,
  totalActions: 74,
  totalReps: 3200,
  totalPhotos: 7,
  totalTimerSeconds: 1920,
  perfectSessionsCount: 2,
  mvpWinsCount: 11,
  totalsByUnit: [
    { unit: 'pompes', total: 1980 },
    { unit: 'squats', total: 1220 },
  ],
};

function makeBundleFixture(): SessionBundle {
  const now = new Date('2026-10-01T12:00:00.000Z').toISOString();
  const started = new Date('2026-10-01T08:00:00.000Z').toISOString();
  const ended = new Date('2026-10-01T11:00:00.000Z').toISOString();

  return {
    session: {
      id: 'sess-1',
      host_id: 'u-alex',
      title: 'Session Test',
      description: null,
      mode: 'coop',
      status: 'completed',
      duration_seconds: 4 * 3600,
      started_at: started,
      paused_at: null,
      ended_at: ended,
      elapsed_seconds_before_pause: 0,
      invite_code: 'RUSH-TEST',
      is_template: false,
      created_at: started,
    },
    participants: [
      {
        id: 'p-1',
        session_id: 'sess-1',
        user_id: 'u-alex',
        team_name: null,
        role: 'host',
        joined_at: started,
        profile: {
          id: 'u-alex',
          display_name: 'Alex',
          avatar_url: null,
          friend_code: 'ALEX#0001',
          created_at: started,
        },
      },
      {
        id: 'p-2',
        session_id: 'sess-1',
        user_id: 'u-lucas',
        team_name: null,
        role: 'member',
        joined_at: started,
        profile: {
          id: 'u-lucas',
          display_name: 'Lucas',
          avatar_url: null,
          friend_code: 'LUCAS#0002',
          created_at: started,
        },
      },
    ],
    challenges: [
      {
        id: 'c-1',
        session_id: 'sess-1',
        exercise_id: 'pushups',
        title: '500 pompes',
        category: 'sport',
        scope: 'individual',
        type: 'counter',
        target_value: 500,
        unit: 'pompes',
        quick_steps: [10, 50],
        points: 200,
        interval_minutes: null,
        sort_order: 0,
        created_at: started,
      },
      {
        id: 'c-2',
        session_id: 'sess-1',
        exercise_id: 'plank',
        title: '5 min gainage',
        category: 'sport',
        scope: 'individual',
        type: 'timer',
        target_value: 300,
        unit: 'min',
        quick_steps: [60],
        points: 100,
        interval_minutes: null,
        sort_order: 1,
        created_at: started,
      },
    ],
    logs: [
      {
        id: 'l-1',
        session_id: 'sess-1',
        challenge_id: 'c-1',
        user_id: 'u-alex',
        delta_value: 600,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: now,
        deleted_at: null,
      },
      {
        id: 'l-2',
        session_id: 'sess-1',
        challenge_id: 'c-1',
        user_id: 'u-lucas',
        delta_value: 400,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: now,
        deleted_at: null,
      },
      {
        id: 'l-deleted',
        session_id: 'sess-1',
        challenge_id: 'c-1',
        user_id: 'u-lucas',
        delta_value: 999,
        slot_index: null,
        note: 'Annulé',
        photo_path: null,
        created_at: now,
        deleted_at: now,
      },
      {
        id: 'l-3',
        session_id: 'sess-1',
        challenge_id: 'c-2',
        user_id: 'u-alex',
        delta_value: 360,
        slot_index: null,
        note: null,
        photo_path: 'photo-1.webp',
        created_at: now,
        deleted_at: null,
      },
      {
        id: 'l-4',
        session_id: 'sess-1',
        challenge_id: 'c-2',
        user_id: 'u-lucas',
        delta_value: 240,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: now,
        deleted_at: null,
      },
    ],
  };
}

describe('profileHighlights', () => {
  it('sanitizes highlights: max 3, deduplicates, filters invalid entries, preserves order', () => {
    const raw = [
      { kind: 'stat', id: 'total_reps' },
      { kind: 'stat', id: 'unknown_stat' },
      { kind: 'achievement', id: 'reps-2500' },
      { kind: 'stat', id: 'total_reps' }, // duplicate
      { kind: 'invalid', id: 'total_hours' },
      { kind: 'achievement', id: 'nonexistent-trophy' },
      { kind: 'stat', id: 'mvp_wins' },
      { kind: 'stat', id: 'total_photos' }, // 4th valid -> trimmed
    ];

    const sanitized = sanitizeFeaturedHighlights(raw);
    expect(sanitized).toEqual([
      { kind: 'stat', id: 'total_reps' },
      { kind: 'achievement', id: 'reps-2500' },
      { kind: 'stat', id: 'mvp_wins' },
    ]);
    expect(sanitized).toHaveLength(MAX_FEATURED_HIGHLIGHTS);
    expect(sanitizeFeaturedHighlights(null)).toEqual([]);
    expect(sanitizeFeaturedHighlights('not-an-array')).toEqual([]);
  });

  it('reorders and toggles highlights cleanly without mutating the source array', () => {
    const initial: FeaturedHighlight[] = [
      { kind: 'stat', id: 'total_reps' },
      { kind: 'achievement', id: 'reps-2500' },
      { kind: 'stat', id: 'mvp_wins' },
    ];

    const moved = reorderFeaturedHighlights(initial, 2, 0);
    expect(moved).toEqual([
      { kind: 'stat', id: 'mvp_wins' },
      { kind: 'stat', id: 'total_reps' },
      { kind: 'achievement', id: 'reps-2500' },
    ]);
    // Source unchanged
    expect(initial[0].id).toBe('total_reps');
    expect(areHighlightListsEqual(initial, moved)).toBe(false);

    // Out-of-bounds reorder returns identical order
    expect(areHighlightListsEqual(reorderFeaturedHighlights(initial, -1, 1), initial)).toBe(true);

    // Toggle cap at 3: adding a 4th does nothing
    const capped = toggleFeaturedHighlight(initial, { kind: 'stat', id: 'total_hours' });
    expect(areHighlightListsEqual(capped, initial)).toBe(true);

    // Toggle off removes item, then adding a new one succeeds
    const removed = toggleFeaturedHighlight(initial, { kind: 'achievement', id: 'reps-2500' });
    expect(removed).toHaveLength(2);
    const added = toggleFeaturedHighlight(removed, { kind: 'stat', id: 'total_hours' });
    expect(added).toEqual([
      { kind: 'stat', id: 'total_reps' },
      { kind: 'stat', id: 'mvp_wins' },
      { kind: 'stat', id: 'total_hours' },
    ]);
  });

  it('picks smart defaults preferring the highest-tier unlocked trophy and active stats', () => {
    const achievements = computeAchievementsFromAggregatedStats(sampleStats);
    const defaults = getDefaultFeaturedHighlights(sampleStats, achievements);

    expect(defaults).toHaveLength(3);
    // hours-100 is diamond & unlocked (110/100 h)
    expect(defaults[0]).toEqual({ kind: 'achievement', id: 'hours-100' });
    expect(defaults[1]).toEqual({ kind: 'stat', id: 'mvp_wins' });
    expect(defaults[2]).toEqual({ kind: 'stat', id: 'total_reps' });

    // Empty account still gets 3 valid defaults
    const emptyStats: FriendAggregatedStats = {
      totalSessions: 0,
      completedSessions: 0,
      groupSessionsCount: 0,
      totalHoursPlayed: 0,
      avgCompletionPct: 0,
      totalActions: 0,
      totalReps: 0,
      totalPhotos: 0,
      totalTimerSeconds: 0,
      perfectSessionsCount: 0,
      mvpWinsCount: 0,
      totalsByUnit: [],
    };
    const emptyDefaults = getDefaultFeaturedHighlights(
      emptyStats,
      computeAchievementsFromAggregatedStats(emptyStats),
    );
    expect(emptyDefaults).toHaveLength(3);
  });

  it('resolves stats and both unlocked/locked achievements accurately', () => {
    const achievements = computeAchievementsFromAggregatedStats(sampleStats);
    const selected: FeaturedHighlight[] = [
      { kind: 'stat', id: 'top_exercise' },
      { kind: 'achievement', id: 'hours-100' }, // unlocked (diamond)
      { kind: 'achievement', id: 'reps-10000' }, // locked (3200 / 10000)
    ];

    const resolved = resolveFeaturedHighlights(selected, sampleStats, achievements);
    expect(resolved.isDefault).toBe(false);
    expect(resolved.items).toHaveLength(3);

    expect(resolved.items[0].title).toBe('Exercice favori');
    expect(resolved.items[0].subtitle).toBe('pompes');
    expect(resolved.items[1].title).toBe('Légende du Rush');
    expect(resolved.items[1].value).toBe('Débloqué');
    expect(resolved.items[1].tier).toBe('diamond');
    expect(resolved.items[2].title).toBe('Machine de guerre');
    expect(resolved.items[2].unlocked).toBe(false);
    expect(resolved.items[2].value).toBe('32%');

    // Empty list falls back to defaults unless disabled
    const fallbackRes = resolveFeaturedHighlights([], sampleStats, achievements);
    expect(fallbackRes.isDefault).toBe(true);
    expect(fallbackRes.items).toHaveLength(3);

    const noFallbackRes = resolveFeaturedHighlights([], sampleStats, achievements, {
      fallbackToDefault: false,
    });
    expect(noFallbackRes.isDefault).toBe(false);
    expect(noFallbackRes.items).toHaveLength(0);

    // Picker options include all stats and achievements with unlocked trophies sorted first
    const picker = getHighlightPickerOptions(sampleStats, achievements);
    expect(picker.filter((p) => p.kind === 'stat').length).toBe(10);
    expect(picker.filter((p) => p.kind === 'achievement').length).toBe(12);
  });

  it('matches computeCareerAchievements parity and ignores soft-deleted logs', () => {
    const bundle = makeBundleFixture();
    const alexStats = computeFriendAggregatedStats('u-alex', [bundle]);
    const lucasStats = computeFriendAggregatedStats('u-lucas', [bundle]);

    // Soft-deleted log of 999 reps for Lucas must be ignored
    expect(lucasStats.totalReps).toBe(400);
    expect(alexStats.totalReps).toBe(600);
    // Session has only 2 challenges (< 3 required for perfect-5 trophy)
    expect(alexStats.perfectSessionsCount).toBe(0);
    expect(alexStats.mvpWinsCount).toBe(1);
    expect(lucasStats.mvpWinsCount).toBe(0);

    const fromAgg = computeAchievementsFromAggregatedStats(alexStats);
    const fromBundles = computeCareerAchievements('u-alex', [bundle]);
    expect(fromAgg).toEqual(fromBundles);

    const { headToHead, sharedSessions } = buildSharedSessionsOverview('u-alex', 'u-lucas', [
      bundle,
    ]);
    expect(headToHead.sessionsTogether).toBe(1);
    expect(headToHead.viewerLeadCount).toBe(1);
    expect(headToHead.friendLeadCount).toBe(0);
    expect(headToHead.viewerMvpCount).toBe(1);
    expect(headToHead.viewerRepsTotal).toBe(600);
    expect(headToHead.friendRepsTotal).toBe(400);
    expect(sharedSessions[0].overallCompletionPct).toBe(100);
  });

  it('deduplicates spelling variants canonically in friend profile stats and top_exercise highlight', () => {
    const bundle = makeBundleFixture();
    const variantBundle: SessionBundle = {
      ...bundle,
      session: { ...bundle.session, id: 'sess-2', title: 'Variantes Sport' },
      challenges: [
        {
          id: 'c-var-1',
          session_id: 'sess-2',
          exercise_id: null,
          title: '100 Push-Ups',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 100,
          unit: 'push-ups',
          quick_steps: [10],
          points: 100,
          interval_minutes: null,
          sort_order: 0,
          created_at: bundle.session.created_at,
        },
        {
          id: 'c-var-2',
          session_id: 'sess-2',
          exercise_id: null,
          title: '50 pompe',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 50,
          unit: 'pompe',
          quick_steps: [10],
          points: 50,
          interval_minutes: null,
          sort_order: 1,
          created_at: bundle.session.created_at,
        },
      ],
      logs: [
        {
          id: 'lv-1',
          session_id: 'sess-2',
          challenge_id: 'c-var-1',
          user_id: 'u-alex',
          delta_value: 120,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: bundle.session.created_at,
          deleted_at: null,
        },
        {
          id: 'lv-2',
          session_id: 'sess-2',
          challenge_id: 'c-var-2',
          user_id: 'u-alex',
          delta_value: 80,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: bundle.session.created_at,
          deleted_at: null,
        },
      ],
    };

    const stats = computeFriendAggregatedStats('u-alex', [bundle, variantBundle]);
    // 600 (c-1 Pompes) + 120 (Push-Ups) + 80 (pompe) = 800 Pompes canoniques sans doublon
    const pushups = stats.totalsByExercise?.find((e) => e.exerciseId === 'pushups');
    expect(pushups).toMatchObject({
      label: 'Pompes',
      kind: 'counter',
      total: 800,
    });
    expect(stats.totalsByUnit).toEqual([{ unit: 'Pompes', total: 800 }]);

    const resolved = resolveFeaturedHighlights(
      [{ kind: 'stat', id: 'top_exercise' }],
      stats,
      computeAchievementsFromAggregatedStats(stats),
    );
    expect(resolved.items[0].subtitle).toBe('Pompes');
    expect(resolved.items[0].value).toBe('800');
  });
});

describe('friend profile & featured highlights (Demo Mode integration)', () => {
  function setupMockStorage() {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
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
      },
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

  it('persists featured_highlights (max 3), loads accepted friend overview, allows self preview, and blocks pending users', async () => {
    setupMockStorage();
    const [{ resetDemoDb, loadDemoDb, saveDemoDb }, { dataService }] = await Promise.all([
      import('../services/demoStore'),
      import('../services/dataService'),
    ]);

    resetDemoDb();

    // Update featured highlights with duplicates & >3 items -> sanitized to 3
    const updated = await dataService.updateFeaturedHighlights('demo-user-me', [
      { kind: 'stat', id: 'mvp_wins' },
      { kind: 'achievement', id: 'reps-2500' },
      { kind: 'stat', id: 'mvp_wins' },
      { kind: 'stat', id: 'total_hours' },
      { kind: 'stat', id: 'total_photos' },
    ]);
    expect(updated.featured_highlights).toEqual([
      { kind: 'stat', id: 'mvp_wins' },
      { kind: 'achievement', id: 'reps-2500' },
      { kind: 'stat', id: 'total_hours' },
    ]);

    // Accepted friend overview (Lucas)
    const lucasOverview = await dataService.getFriendProfileOverview(
      'demo-user-me',
      'demo-user-lucas',
    );
    expect(lucasOverview.isSelf).toBe(false);
    expect(lucasOverview.profile.display_name).toBe('Lucas');
    expect(lucasOverview.friendshipSince).not.toBeNull();
    expect(lucasOverview.stats.totalSessions).toBeGreaterThanOrEqual(3);
    expect(lucasOverview.achievements).toHaveLength(12);
    expect(lucasOverview.sharedSessions.length).toBeGreaterThanOrEqual(3);
    expect(lucasOverview.headToHead.sessionsTogether).toBe(lucasOverview.sharedSessions.length);

    // Self public preview
    const selfOverview = await dataService.getFriendProfileOverview('demo-user-me', 'demo-user-me');
    expect(selfOverview.isSelf).toBe(true);
    expect(selfOverview.profile.featured_highlights).toEqual([
      { kind: 'stat', id: 'mvp_wins' },
      { kind: 'achievement', id: 'reps-2500' },
      { kind: 'stat', id: 'total_hours' },
    ]);

    // Pending friend (Chloé) must be blocked
    await expect(
      dataService.getFriendProfileOverview('demo-user-me', 'demo-user-chloe'),
    ).rejects.toThrow(/ami/i);

    // Backwards compatibility with legacy localStorage missing featured_highlights
    const db = loadDemoDb();
    for (const p of db.profiles) {
      delete p.featured_highlights;
    }
    saveDemoDb(db);
    const reloaded = loadDemoDb();
    expect(reloaded.profiles.every((p) => Array.isArray(p.featured_highlights))).toBe(true);
  });
});
