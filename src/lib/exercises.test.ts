import { describe, expect, it } from 'vitest';
import {
  CANONICAL_EXERCISES,
  getMostUsedExercises,
  normalizeExerciseText,
  resolveCanonicalExercise,
  searchExercises,
} from './exercises';
import type { SessionBundle } from '../types';

function makeMinimalBundle(params: {
  sessionId: string;
  challenges: SessionBundle['challenges'];
  logs: SessionBundle['logs'];
}): SessionBundle {
  const start = '2026-12-20T10:00:00Z';
  return {
    session: {
      id: params.sessionId,
      host_id: 'u1',
      title: `Session ${params.sessionId}`,
      description: null,
      mode: 'coop',
      status: 'completed',
      duration_seconds: 3600,
      started_at: start,
      paused_at: null,
      ended_at: '2026-12-20T11:00:00Z',
      elapsed_seconds_before_pause: 0,
      invite_code: `RUSH-${params.sessionId}`,
      is_template: false,
      created_at: start,
    },
    participants: [
      {
        id: `p-${params.sessionId}`,
        session_id: params.sessionId,
        user_id: 'u1',
        team_name: null,
        role: 'host',
        joined_at: start,
      },
    ],
    challenges: params.challenges,
    logs: params.logs,
  };
}

describe('exercises catalog & canonical resolution', () => {
  it('normalizes accents, casing, hyphens, punctuation, and extra spaces', () => {
    expect(normalizeExerciseText('  Montées de-genoux ! ')).toBe('montees de genoux');
    expect(normalizeExerciseText('Push-Ups / POMPES')).toBe('push ups pompes');
    expect(normalizeExerciseText('Corde à sauter')).toBe('corde a sauter');
  });

  it('resolves French/English/singular/plural/accented variants with or without exercise_id', () => {
    const pushupVariants = [
      { exercise_id: 'pushups', title: '400 pompes', unit: 'pompes' },
      { exercise_id: null, title: 'pompe', unit: 'pompe' },
      { exercise_id: null, title: 'Pompes', unit: 'Pompes' },
      { exercise_id: null, title: '100 push-ups', unit: 'reps' },
      { exercise_id: null, title: 'Pushups challenge', unit: '' },
      { exercise_id: null, title: '50 Push Ups', unit: 'push-up' },
      { exercise_id: null, title: 'Défi haut du corps', unit: 'pompes' },
    ];
    for (const input of pushupVariants) {
      expect(resolveCanonicalExercise({ ...input, category: 'sport', type: 'counter' })?.id).toBe(
        'pushups',
      );
    }

    // Timer & accented variants
    expect(
      resolveCanonicalExercise({ title: '15 min de gainage', unit: 'min', type: 'timer' })?.id,
    ).toBe('plank');
    expect(
      resolveCanonicalExercise({ title: 'Plank challenge', unit: 'min', type: 'timer' })?.id,
    ).toBe('plank');
    expect(
      resolveCanonicalExercise({ title: 'Chaise murale 10 min', unit: 'min', type: 'timer' })?.id,
    ).toBe('wall_sit');
    expect(
      resolveCanonicalExercise({ title: 'Wall-sit', unit: 'min', type: 'timer' })?.id,
    ).toBe('wall_sit');
    expect(
      resolveCanonicalExercise({ title: '200 Relevés de buste', unit: 'reps', type: 'counter' })
        ?.id,
    ).toBe('sit_ups');
    expect(
      resolveCanonicalExercise({ title: '100 montées de genoux', unit: 'reps', type: 'counter' })
        ?.id,
    ).toBe('high_knees');
    expect(
      resolveCanonicalExercise({ title: '500 sauts à la corde', unit: 'sauts', type: 'counter' })
        ?.id,
    ).toBe('jump_rope');

    // Non-sport gaming/fun/boolean or unknown custom exercises return null
    expect(
      resolveCanonicalExercise({ title: '10 wins Bedwars', unit: 'wins', category: 'gaming', type: 'counter' }),
    ).toBeNull();
    expect(
      resolveCanonicalExercise({ title: 'Finir Minecraft', category: 'sport', type: 'boolean' }),
    ).toBeNull();
    expect(
      resolveCanonicalExercise({ title: 'Escalade bloc', unit: 'voies', category: 'sport', type: 'counter' }),
    ).toBeNull();
  });

  it('filters catalog accurately via searchExercises using names and aliases', () => {
    expect(searchExercises('')).toHaveLength(CANONICAL_EXERCISES.length);
    expect(searchExercises('push')[0]?.id).toBe('pushups');
    expect(searchExercises('wall sit')[0]?.id).toBe('wall_sit');
    expect(searchExercises('corde')[0]?.id).toBe('jump_rope');
    expect(searchExercises('montees')[0]?.id).toBe('high_knees');
    expect(searchExercises('xyz-inexistant')).toEqual([]);
  });

  it('ranks most-used exercises from user history while merging variants and ignoring soft-deleted logs', () => {
    const start = '2026-12-20T10:00:00Z';
    const b1 = makeMinimalBundle({
      sessionId: 's1',
      challenges: [
        {
          id: 'c1',
          session_id: 's1',
          exercise_id: null,
          title: '200 push-ups',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 200,
          unit: 'push-ups',
          quick_steps: [10, 20],
          points: 100,
          interval_minutes: null,
          sort_order: 0,
          created_at: start,
        },
        {
          id: 'c2',
          session_id: 's1',
          exercise_id: 'squats',
          title: '150 squats',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 150,
          unit: 'squats',
          quick_steps: [10, 25],
          points: 100,
          interval_minutes: null,
          sort_order: 1,
          created_at: start,
        },
      ],
      logs: [
        {
          id: 'l1',
          session_id: 's1',
          challenge_id: 'c1',
          user_id: 'u1',
          delta_value: 50,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-20T10:10:00Z',
          deleted_at: null,
        },
        // Log annulé énorme sur squats -> doit être ignoré !
        {
          id: 'l2-deleted',
          session_id: 's1',
          challenge_id: 'c2',
          user_id: 'u1',
          delta_value: 5000,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-20T10:15:00Z',
          deleted_at: '2026-12-20T10:16:00Z',
        },
        {
          id: 'l3',
          session_id: 's1',
          challenge_id: 'c2',
          user_id: 'u1',
          delta_value: 40,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-20T10:20:00Z',
          deleted_at: null,
        },
        // Log d'un autre joueur -> ne doit pas compter pour u1
        {
          id: 'l4-other',
          session_id: 's1',
          challenge_id: 'c2',
          user_id: 'u2',
          delta_value: 300,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-20T10:25:00Z',
          deleted_at: null,
        },
      ],
    });

    const b2 = makeMinimalBundle({
      sessionId: 's2',
      challenges: [
        {
          id: 'c3',
          session_id: 's2',
          exercise_id: 'pushups',
          title: 'Pompes',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 100,
          unit: 'pompes',
          quick_steps: [10, 20],
          points: 100,
          interval_minutes: null,
          sort_order: 0,
          created_at: start,
        },
        {
          id: 'c4',
          session_id: 's2',
          exercise_id: null,
          title: '10 min planche',
          category: 'sport',
          scope: 'individual',
          type: 'timer',
          target_value: 600,
          unit: 'min',
          quick_steps: [60],
          points: 100,
          interval_minutes: null,
          sort_order: 1,
          created_at: start,
        },
      ],
      logs: [
        {
          id: 'l5',
          session_id: 's2',
          challenge_id: 'c3',
          user_id: 'u1',
          delta_value: 75,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-21T10:10:00Z',
          deleted_at: null,
        },
        {
          id: 'l6',
          session_id: 's2',
          challenge_id: 'c4',
          user_id: 'u1',
          delta_value: 180,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-21T10:20:00Z',
          deleted_at: null,
        },
      ],
    });

    const ranked = getMostUsedExercises('u1', [b1, b2]);
    expect(ranked.map((r) => r.exercise.id)).toEqual(['pushups', 'plank', 'squats']);
    expect(ranked[0]).toMatchObject({
      sessionCount: 2,
      logCount: 2,
      totalValue: 125,
      kind: 'counter',
      unit: 'pompes',
    });
    expect(ranked[1]).toMatchObject({
      sessionCount: 1,
      logCount: 1,
      totalValue: 180,
      kind: 'timer',
      unit: 's',
    });
    expect(ranked[2]).toMatchObject({
      sessionCount: 1,
      logCount: 1,
      totalValue: 40,
      kind: 'counter',
      unit: 'squats',
    });
  });
});
