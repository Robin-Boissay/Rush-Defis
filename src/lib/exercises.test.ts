import { describe, expect, it } from 'vitest';
import {
  CANONICAL_EXERCISES,
  findMatchedExerciseAlias,
  getCanonicalExerciseById,
  getMostUsedExercises,
  normalizeExerciseText,
  resolveCanonicalExercise,
  searchExercises,
} from './exercises';
import type { SessionBundle } from '../types';

const LEGACY_EXERCISE_IDS = [
  'pushups',
  'squats',
  'pullups',
  'plank',
  'wall_sit',
  'crunches',
  'burpees',
  'lunges',
  'dips',
  'jumping_jacks',
  'jump_rope',
  'sit_ups',
  'mountain_climbers',
  'high_knees',
  'running',
] as const;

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
  it('exposes a rich, valid catalog (>= 45 exercises) with unique IDs, sequential sort_order, and all 15 legacy IDs', () => {
    expect(CANONICAL_EXERCISES.length).toBeGreaterThanOrEqual(45);
    expect(CANONICAL_EXERCISES.length).toBeLessThanOrEqual(60);

    const ids = CANONICAL_EXERCISES.map((ex) => ex.id);
    expect(new Set(ids).size).toBe(CANONICAL_EXERCISES.length);

    const sortOrders = CANONICAL_EXERCISES.map((ex) => ex.sort_order);
    expect(sortOrders).toEqual(CANONICAL_EXERCISES.map((_, index) => index + 1));

    for (const legacyId of LEGACY_EXERCISE_IDS) {
      const found = getCanonicalExerciseById(legacyId);
      expect(found, `missing legacy exercise ${legacyId}`).not.toBeNull();
    }

    // Aliases propres : pas de chaînes vides ni de doublon exact du nom principal
    for (const ex of CANONICAL_EXERCISES) {
      const normName = normalizeExerciseText(ex.name);
      const seenAliases = new Set<string>();
      for (const alias of ex.aliases) {
        const normAlias = normalizeExerciseText(alias);
        expect(normAlias.length, `empty alias on ${ex.id}`).toBeGreaterThan(0);
        expect(normAlias, `redundant alias "${alias}" on ${ex.id}`).not.toBe(normName);
        expect(seenAliases.has(normAlias), `duplicate alias "${alias}" on ${ex.id}`).toBe(false);
        seenAliases.add(normAlias);
      }
    }
  });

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

    // Legacy backward compatibility across all 15 historic exercises without exercise_id
    const legacyResolutions: { title: string; unit: string; type: 'counter' | 'timer'; expected: string }[] = [
      { title: '200 pompes classiques', unit: 'pompes', type: 'counter', expected: 'pushups' },
      { title: '150 squats', unit: 'squats', type: 'counter', expected: 'squats' },
      { title: '50 pull-ups', unit: 'reps', type: 'counter', expected: 'pullups' },
      { title: '15 min de gainage', unit: 'min', type: 'timer', expected: 'plank' },
      { title: 'Plank challenge', unit: 'min', type: 'timer', expected: 'plank' },
      { title: 'Chaise murale 10 min', unit: 'min', type: 'timer', expected: 'wall_sit' },
      { title: 'Wall-sit', unit: 'min', type: 'timer', expected: 'wall_sit' },
      { title: '300 crunches', unit: 'reps', type: 'counter', expected: 'crunches' },
      { title: '100 burpees', unit: 'burpees', type: 'counter', expected: 'burpees' },
      { title: '80 fentes alternées', unit: 'fentes', type: 'counter', expected: 'lunges' },
      { title: '60 dips triceps', unit: 'dips', type: 'counter', expected: 'dips' },
      { title: '200 jumping-jacks', unit: 'sauts', type: 'counter', expected: 'jumping_jacks' },
      { title: '500 sauts à la corde', unit: 'sauts', type: 'counter', expected: 'jump_rope' },
      { title: '200 Relevés de buste', unit: 'reps', type: 'counter', expected: 'sit_ups' },
      { title: '100 sit-up challenge', unit: 'reps', type: 'counter', expected: 'sit_ups' },
      { title: '120 mountain climbers', unit: 'reps', type: 'counter', expected: 'mountain_climbers' },
      { title: '100 montées de genoux', unit: 'reps', type: 'counter', expected: 'high_knees' },
      { title: '10 km footing', unit: 'km', type: 'counter', expected: 'running' },
    ];
    for (const item of legacyResolutions) {
      expect(
        resolveCanonicalExercise({
          title: item.title,
          unit: item.unit,
          type: item.type,
          category: 'sport',
        })?.id,
        `failed legacy resolution for "${item.title}"`,
      ).toBe(item.expected);
    }

    // New catalog exercises also resolve cleanly
    expect(
      resolveCanonicalExercise({ title: '50 bench press', unit: 'reps', type: 'counter' })?.id,
    ).toBe('bench_press');
    expect(
      resolveCanonicalExercise({ title: '2000m rameur', unit: 'm', type: 'counter' })?.id,
    ).toBe('rowing_machine');
    expect(
      resolveCanonicalExercise({ title: '5 min gainage latéral', unit: 'min', type: 'timer' })?.id,
    ).toBe('side_plank');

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

  it('supports real-time letter-by-letter filtering ("p" -> "pl" -> "plan") and surfaces matched alias', () => {
    const plank = getCanonicalExerciseById('plank')!;
    const pushups = getCanonicalExerciseById('pushups')!;
    const wallSit = getCanonicalExerciseById('wall_sit')!;

    // 1re lettre : "p" -> Pompes (préfixe nom, sort_order 1) en premier, Gainage inclus via alias "planche"
    const resP = searchExercises('p');
    expect(resP[0]?.id).toBe('pushups');
    expect(resP.some((ex) => ex.id === 'plank')).toBe(true);
    expect(findMatchedExerciseAlias(pushups, 'p')).toBeNull();
    expect(findMatchedExerciseAlias(plank, 'p')).toBe('planche');

    // 2e lettre : "pl" -> Gainage passe #1 via préfixe d'alias "planche"
    const resPl = searchExercises('pl');
    expect(resPl[0]?.id).toBe('plank');
    expect(findMatchedExerciseAlias(plank, 'pl')).toBe('planche');

    // 4e lettre : "plan" -> Gainage #1, alias affiché "planche"
    const resPlan = searchExercises('plan');
    expect(resPlan[0]?.id).toBe('plank');
    expect(findMatchedExerciseAlias(plank, 'plan')).toBe('planche');

    // Requête anglaise exacte "plank" -> alias affiché "plank"
    expect(searchExercises('plank')[0]?.id).toBe('plank');
    expect(findMatchedExerciseAlias(plank, 'plank')).toBe('plank');

    // Requête sur le nom principal "gain" -> pas d'alias affiché
    expect(searchExercises('gain')[0]?.id).toBe('plank');
    expect(findMatchedExerciseAlias(plank, 'gain')).toBeNull();

    // Alias "chaise murale" vs nom principal "Chaise"
    expect(findMatchedExerciseAlias(wallSit, 'chaise')).toBeNull();
    expect(findMatchedExerciseAlias(wallSit, 'chaise mur')).toBe('chaise murale');
    expect(findMatchedExerciseAlias(wallSit, 'wall')).toBe('wall sit');
  });

  it('ranks exact name > name prefix > exact alias > alias prefix > name substring > alias substring > multi-word', () => {
    // Match exact nom ("Abdos") > préfixe du nom ("Abdos vélo") > préfixe d'alias ("Russian twists" via "abdos obliques")
    const abdosResults = searchExercises('abdos');
    expect(abdosResults[0]?.id).toBe('crunches');
    expect(abdosResults[1]?.id).toBe('bicycle_crunches');
    const russianIdx = abdosResults.findIndex((ex) => ex.id === 'russian_twists');
    expect(russianIdx).toBeGreaterThan(1);

    // Match exact nom ("Pompes") > préfixe du nom ("Pompes diamant")
    const pompesResults = searchExercises('pompes');
    expect(pompesResults[0]?.id).toBe('pushups');
    expect(pompesResults[1]?.id).toBe('diamond_pushups');

    // Préfixe du nom ("Squats") vs préfixe d'alias ("Squats bulgares" via "fentes bulgares" quand on cherche "fent")
    const fentesResults = searchExercises('fent');
    expect(fentesResults[0]?.id).toBe('lunges');
    expect(fentesResults.some((ex) => ex.id === 'bulgarian_split_squats')).toBe(true);

    // Préfixe d'alias ("push" -> Pompes via "push up") > sous-chaîne dans un alias ("diamond push up")
    const pushResults = searchExercises('push');
    expect(pushResults[0]?.id).toBe('pushups');
    const diamondIdx = pushResults.findIndex((ex) => ex.id === 'diamond_pushups');
    expect(diamondIdx).toBeGreaterThan(0);

    // Correspondance multi-mots dans le désordre ("genoux montees" -> Montées de genoux)
    const multiResults = searchExercises('genoux montees');
    expect(multiResults[0]?.id).toBe('high_knees');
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
