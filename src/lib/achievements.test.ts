import { describe, expect, it } from 'vitest';
import type { SessionBundle } from '../types';
import {
  computeCareerAchievements,
  computeCategoryBreakdown,
  computePersonalRecordsByExercise,
} from './achievements';

function makeBundle(): SessionBundle {
  const start = '2026-12-20T10:00:00Z';
  const end = '2026-12-20T20:00:00Z';
  return {
    session: {
      id: 's1',
      host_id: 'u1',
      title: 'Marathon 10h',
      description: null,
      mode: 'coop',
      status: 'completed',
      duration_seconds: 10 * 3600,
      started_at: start,
      paused_at: null,
      ended_at: end,
      elapsed_seconds_before_pause: 0,
      invite_code: 'RUSH-1',
      is_template: false,
      created_at: start,
    },
    participants: [
      {
        id: 'p1',
        session_id: 's1',
        user_id: 'u1',
        team_name: null,
        role: 'host',
        joined_at: start,
        profile: { id: 'u1', display_name: 'Alex', avatar_url: null, friend_code: 'ALEX#1', created_at: start },
      },
      {
        id: 'p2',
        session_id: 's1',
        user_id: 'u2',
        team_name: null,
        role: 'member',
        joined_at: start,
        profile: { id: 'u2', display_name: 'Lucas', avatar_url: null, friend_code: 'LUCA#2', created_at: start },
      },
    ],
    challenges: [
      {
        id: 'c1',
        session_id: 's1',
        exercise_id: 'pushups',
        title: '300 pompes',
        category: 'sport',
        scope: 'individual',
        type: 'counter',
        target_value: 300,
        unit: 'pompes',
        quick_steps: [10, 50],
        points: 100,
        interval_minutes: null,
        sort_order: 0,
        created_at: start,
      },
      {
        id: 'c2',
        session_id: 's1',
        exercise_id: 'plank',
        title: '15 min gainage',
        category: 'sport',
        scope: 'individual',
        type: 'timer',
        target_value: 900,
        unit: 'min',
        quick_steps: [60],
        points: 100,
        interval_minutes: null,
        sort_order: 1,
        created_at: start,
      },
      {
        id: 'c3',
        session_id: 's1',
        exercise_id: null,
        title: 'Finir Minecraft',
        category: 'gaming',
        scope: 'collective',
        type: 'boolean',
        target_value: 1,
        unit: '',
        quick_steps: [1],
        points: 200,
        interval_minutes: null,
        sort_order: 2,
        created_at: start,
      },
    ],
    logs: [
      {
        id: 'l1',
        session_id: 's1',
        challenge_id: 'c1',
        user_id: 'u1',
        delta_value: 600,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-20T12:00:00Z',
        deleted_at: null,
      },
      {
        id: 'l-deleted',
        session_id: 's1',
        challenge_id: 'c1',
        user_id: 'u1',
        delta_value: 9999,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-20T12:05:00Z',
        deleted_at: '2026-12-20T12:06:00Z',
      },
      {
        id: 'l2',
        session_id: 's1',
        challenge_id: 'c2',
        user_id: 'u1',
        delta_value: 1800,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-20T14:00:00Z',
        deleted_at: null,
      },
      {
        id: 'l3',
        session_id: 's1',
        challenge_id: 'c3',
        user_id: 'u1',
        delta_value: 1,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-20T18:00:00Z',
        deleted_at: null,
      },
    ],
  };
}

describe('career achievements & exercise records', () => {
  it('unlocks earned achievements and ignores soft-deleted logs', () => {
    const bundle = makeBundle();
    const achievements = computeCareerAchievements('u1', [bundle]);

    const byId = new Map(achievements.map((a) => [a.id, a]));
    expect(byId.get('first-rush')?.unlocked).toBe(true);
    expect(byId.get('centurion')?.unlocked).toBe(true);
    expect(byId.get('centurion')?.current).toBe(600);
    expect(byId.get('war-machine')?.unlocked).toBe(false); // 9999 deleted ignored
    expect(byId.get('concrete-wall')?.unlocked).toBe(true); // 1800s = 30 min
    expect(byId.get('perfectionist')?.unlocked).toBe(true); // 100% session
    expect(byId.get('podium-king')?.current).toBe(1);
    expect(byId.get('podium-king')?.unlocked).toBe(false);
  });

  it('computes personal records per exercise and category breakdown', () => {
    const bundle = makeBundle();
    const records = computePersonalRecordsByExercise('u1', [bundle]);
    expect(records).toHaveLength(2);
    expect(records[0].label).toBe('Pompes');
    expect(records[0].bestValue).toBe(600);
    expect(records[1].label).toBe('Gainage');
    expect(records[1].bestValue).toBe(1800);

    const breakdown = computeCategoryBreakdown('u1', [bundle]);
    expect(breakdown).toEqual([
      { category: 'sport', label: 'Sport', actions: 2, pct: 67 },
      { category: 'gaming', label: 'Gaming', actions: 1, pct: 33 },
    ]);
  });
});
