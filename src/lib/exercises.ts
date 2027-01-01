import type { Challenge, ChallengeType, ExerciseDefinition, SessionBundle } from '../types';

export const CANONICAL_EXERCISES: ExerciseDefinition[] = [
  // ── 1..15 : Classiques historiques (IDs conservés pour rétrocompatibilité) ──
  {
    id: 'pushups',
    name: 'Pompes',
    default_unit: 'pompes',
    default_type: 'counter',
    default_quick_steps: [5, 10, 20, 50],
    aliases: ['push up'],
    sort_order: 1,
  },
  {
    id: 'squats',
    name: 'Squats',
    default_unit: 'squats',
    default_type: 'counter',
    default_quick_steps: [10, 20, 25, 50],
    aliases: ['air squat', 'flexion'],
    sort_order: 2,
  },
  {
    id: 'pullups',
    name: 'Tractions',
    default_unit: 'tractions',
    default_type: 'counter',
    default_quick_steps: [1, 2, 5, 10],
    aliases: ['pull up', 'chin up'],
    sort_order: 3,
  },
  {
    id: 'plank',
    name: 'Gainage',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [30, 60, 120],
    aliases: ['planche', 'plank'],
    sort_order: 4,
  },
  {
    id: 'wall_sit',
    name: 'Chaise',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [30, 60, 120],
    aliases: ['wall sit', 'chaise murale'],
    sort_order: 5,
  },
  {
    id: 'crunches',
    name: 'Abdos',
    default_unit: 'abdos',
    default_type: 'counter',
    default_quick_steps: [10, 20, 30, 50],
    aliases: ['crunch', 'abdominaux', 'abs'],
    sort_order: 6,
  },
  {
    id: 'burpees',
    name: 'Burpees',
    default_unit: 'burpees',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 20],
    aliases: ['burpie'],
    sort_order: 7,
  },
  {
    id: 'lunges',
    name: 'Fentes',
    default_unit: 'fentes',
    default_type: 'counter',
    default_quick_steps: [10, 20, 40],
    aliases: ['lunge'],
    sort_order: 8,
  },
  {
    id: 'dips',
    name: 'Dips',
    default_unit: 'dips',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 25],
    aliases: ['dips triceps'],
    sort_order: 9,
  },
  {
    id: 'jumping_jacks',
    name: 'Jumping Jacks',
    default_unit: 'sauts',
    default_type: 'counter',
    default_quick_steps: [20, 50, 100],
    aliases: ['saut en étoile'],
    sort_order: 10,
  },
  {
    id: 'jump_rope',
    name: 'Corde à sauter',
    default_unit: 'sauts',
    default_type: 'counter',
    default_quick_steps: [25, 50, 100, 200],
    aliases: ['jump rope', 'skipping', 'saut à la corde', 'double under'],
    sort_order: 11,
  },
  {
    id: 'sit_ups',
    name: 'Sit-ups',
    default_unit: 'sit-ups',
    default_type: 'counter',
    default_quick_steps: [10, 20, 30, 50],
    aliases: ['relevé de buste'],
    sort_order: 12,
  },
  {
    id: 'mountain_climbers',
    name: 'Mountain Climbers',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 20, 40, 50],
    aliases: ['grimpeur'],
    sort_order: 13,
  },
  {
    id: 'high_knees',
    name: 'Montées de genoux',
    default_unit: 'montées',
    default_type: 'counter',
    default_quick_steps: [20, 40, 60, 100],
    aliases: ['high knee', 'genoux hauts'],
    sort_order: 14,
  },
  {
    id: 'running',
    name: 'Course à pied',
    default_unit: 'km',
    default_type: 'counter',
    default_quick_steps: [1, 2, 3, 5],
    aliases: ['course', 'footing', 'jogging', 'running', 'run'],
    sort_order: 15,
  },

  // ── 16..23 : Poids du corps & Haut du corps ──
  {
    id: 'diamond_pushups',
    name: 'Pompes diamant',
    default_unit: 'pompes',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 25],
    aliases: ['diamond push up', 'pompes serrées'],
    sort_order: 16,
  },
  {
    id: 'incline_pushups',
    name: 'Pompes inclinées',
    default_unit: 'pompes',
    default_type: 'counter',
    default_quick_steps: [5, 10, 20, 30],
    aliases: ['incline push up'],
    sort_order: 17,
  },
  {
    id: 'decline_pushups',
    name: 'Pompes déclinées',
    default_unit: 'pompes',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 25],
    aliases: ['decline push up'],
    sort_order: 18,
  },
  {
    id: 'pike_pushups',
    name: 'Pompes pike',
    default_unit: 'pompes',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 20],
    aliases: ['pike push up', 'pompes épaules'],
    sort_order: 19,
  },
  {
    id: 'australian_pullups',
    name: 'Tractions australiennes',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 25],
    aliases: ['rowing inversé', 'inverted row'],
    sort_order: 20,
  },
  {
    id: 'muscle_ups',
    name: 'Muscle-ups',
    default_unit: 'muscle-ups',
    default_type: 'counter',
    default_quick_steps: [1, 2, 5, 10],
    aliases: ['bar muscle up'],
    sort_order: 21,
  },
  {
    id: 'handstand_hold',
    name: 'Équilibre sur les mains',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [15, 30, 60],
    aliases: ['handstand', 'poirier'],
    sort_order: 22,
  },
  {
    id: 'dead_hang',
    name: 'Suspension barre fixe',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [15, 30, 60],
    aliases: ['dead hang', 'suspension'],
    sort_order: 23,
  },

  // ── 24..31 : Abdos & Gainage ──
  {
    id: 'side_plank',
    name: 'Gainage latéral',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [30, 60, 90],
    aliases: ['side plank', 'planche latérale'],
    sort_order: 24,
  },
  {
    id: 'hollow_hold',
    name: 'Hollow hold',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [20, 30, 60],
    aliases: ['gainage creux', 'banane'],
    sort_order: 25,
  },
  {
    id: 'superman_hold',
    name: 'Superman',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [20, 30, 60],
    aliases: ['gainage dorsal', 'extension lombaire'],
    sort_order: 26,
  },
  {
    id: 'leg_raises',
    name: 'Relevés de jambes',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 15, 25, 40],
    aliases: ['leg raise', 'toes to bar'],
    sort_order: 27,
  },
  {
    id: 'russian_twists',
    name: 'Russian twists',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 20, 40, 60],
    aliases: ['rotation russe', 'abdos obliques'],
    sort_order: 28,
  },
  {
    id: 'bicycle_crunches',
    name: 'Abdos vélo',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 20, 40, 60],
    aliases: ['bicycle crunch', 'crunch vélo'],
    sort_order: 29,
  },
  {
    id: 'flutter_kicks',
    name: 'Battements de jambes',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [20, 40, 60, 100],
    aliases: ['flutter kick', 'ciseaux abdos'],
    sort_order: 30,
  },
  {
    id: 'v_ups',
    name: 'V-ups',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 25],
    aliases: ['jackknife', 'abdos en V'],
    sort_order: 31,
  },

  // ── 32..40 : Jambes & Fessiers ──
  {
    id: 'jump_squats',
    name: 'Squats sautés',
    default_unit: 'squats',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 25],
    aliases: ['jump squat', 'squat jump'],
    sort_order: 32,
  },
  {
    id: 'bulgarian_split_squats',
    name: 'Squats bulgares',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [6, 10, 15, 20],
    aliases: ['bulgarian split squat', 'fentes bulgares'],
    sort_order: 33,
  },
  {
    id: 'sumo_squats',
    name: 'Squats sumo',
    default_unit: 'squats',
    default_type: 'counter',
    default_quick_steps: [10, 15, 25, 40],
    aliases: ['sumo squat'],
    sort_order: 34,
  },
  {
    id: 'pistol_squats',
    name: 'Pistol squats',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [2, 5, 10, 15],
    aliases: ['squat une jambe'],
    sort_order: 35,
  },
  {
    id: 'glute_bridges',
    name: 'Pont fessier',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 20, 30, 50],
    aliases: ['glute bridge', 'relevé de bassin'],
    sort_order: 36,
  },
  {
    id: 'hip_thrusts',
    name: 'Hip thrust',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [8, 12, 20, 30],
    aliases: ['relevé de hanches'],
    sort_order: 37,
  },
  {
    id: 'calf_raises',
    name: 'Extensions mollets',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [15, 25, 40, 60],
    aliases: ['calf raise'],
    sort_order: 38,
  },
  {
    id: 'step_ups',
    name: 'Step-ups',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 20, 30, 50],
    aliases: ['montées sur banc'],
    sort_order: 39,
  },
  {
    id: 'box_jumps',
    name: 'Box jumps',
    default_unit: 'sauts',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 25],
    aliases: ['saut sur boîte'],
    sort_order: 40,
  },

  // ── 41..49 : Musculation ──
  {
    id: 'bench_press',
    name: 'Développé couché',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [5, 8, 12, 20],
    aliases: ['bench press', 'bench'],
    sort_order: 41,
  },
  {
    id: 'overhead_press',
    name: 'Développé militaire',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [5, 8, 12, 20],
    aliases: ['overhead press', 'développé épaules'],
    sort_order: 42,
  },
  {
    id: 'deadlift',
    name: 'Soulevé de terre',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [3, 5, 8, 12],
    aliases: ['deadlift', 'sdt'],
    sort_order: 43,
  },
  {
    id: 'barbell_row',
    name: 'Rowing dos',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [6, 10, 15, 20],
    aliases: ['rowing barre', 'rowing haltères', 'tirage horizontal'],
    sort_order: 44,
  },
  {
    id: 'bicep_curls',
    name: 'Curl biceps',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [8, 12, 20, 30],
    aliases: ['bicep curl', 'flexion biceps'],
    sort_order: 45,
  },
  {
    id: 'tricep_extensions',
    name: 'Extensions triceps',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [8, 12, 20, 30],
    aliases: ['barre au front', 'skull crusher'],
    sort_order: 46,
  },
  {
    id: 'lateral_raises',
    name: 'Élévations latérales',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 15, 20, 30],
    aliases: ['lateral raise'],
    sort_order: 47,
  },
  {
    id: 'kettlebell_swings',
    name: 'Kettlebell swings',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 15, 25, 40],
    aliases: ['kb swing'],
    sort_order: 48,
  },
  {
    id: 'thrusters',
    name: 'Thrusters',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 20],
    aliases: ['squat développé'],
    sort_order: 49,
  },

  // ── 50..55 : Cardio & Endurance ──
  {
    id: 'rowing_machine',
    name: 'Rameur',
    default_unit: 'm',
    default_type: 'counter',
    default_quick_steps: [250, 500, 1000, 2000],
    aliases: ['ergo', 'concept2', 'aviron indoor'],
    sort_order: 50,
  },
  {
    id: 'cycling',
    name: 'Vélo',
    default_unit: 'km',
    default_type: 'counter',
    default_quick_steps: [2, 5, 10, 20],
    aliases: ['cyclisme', 'spinning', 'bike'],
    sort_order: 51,
  },
  {
    id: 'swimming',
    name: 'Natation',
    default_unit: 'm',
    default_type: 'counter',
    default_quick_steps: [100, 250, 500, 1000],
    aliases: ['nage', 'piscine', 'crawl'],
    sort_order: 52,
  },
  {
    id: 'stair_climbing',
    name: 'Montées d’escaliers',
    default_unit: 'étages',
    default_type: 'counter',
    default_quick_steps: [5, 10, 20, 50],
    aliases: ['escaliers', 'stepper'],
    sort_order: 53,
  },
  {
    id: 'butt_kicks',
    name: 'Talons-fesses',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [20, 40, 60, 100],
    aliases: ['butt kick'],
    sort_order: 54,
  },
  {
    id: 'sprints',
    name: 'Sprints',
    default_unit: 'sprints',
    default_type: 'counter',
    default_quick_steps: [2, 5, 10, 20],
    aliases: ['fractionné'],
    sort_order: 55,
  },
];

/** Unités trop génériques pour identifier à elles seules un exercice canonique. */
const GENERIC_UNITS = new Set([
  '',
  'min',
  'mins',
  'minute',
  'minutes',
  's',
  'sec',
  'seconde',
  'secondes',
  'h',
  'heure',
  'heures',
  'rep',
  'reps',
  'repetition',
  'repetitions',
  'saut',
  'sauts',
  'km',
  'm',
  'metre',
  'metres',
  'montee',
  'montees',
  'serie',
  'series',
  'fois',
  'point',
  'points',
  'pt',
  'pts',
  'photo',
  'photos',
]);

/** Mots-outils / préfixes numériques ignorés lors du nettoyage d'un titre de défi. */
const TITLE_STOPWORDS = new Set([
  'de',
  'd',
  'du',
  'des',
  'le',
  'la',
  'les',
  'un',
  'une',
  'au',
  'aux',
  'en',
  'min',
  'mins',
  'minute',
  'minutes',
  'sec',
  'seconde',
  'secondes',
  'h',
  'km',
  'm',
  'gage',
  'gages',
  'defi',
  'defis',
  'objectif',
  'relais',
  'serie',
  'series',
]);

/**
 * Normalise un texte d'exercice : minuscules, suppression des accents/diacritiques,
 * suppression de la ponctuation/tirets et réduction des espaces multiples.
 */
export function normalizeExerciseText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’\-_/.,;:!?()[\]{}+×*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ramène un mot au singulier courant (ex: "pompes" -> "pompe", "crunches" -> "crunch")
 * afin de limiter les doublons singulier/pluriel sur les variantes orthographiques.
 */
export function singularizeExerciseToken(token: string): string {
  if (token === 'ups') return 'up';
  if (token.length <= 3) return token;
  if (token.endsWith('aux') && token.length > 5) {
    return `${token.slice(0, -3)}al`;
  }
  if (token.endsWith('ches') || token.endsWith('shes') || token.endsWith('xes')) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

export function normalizeExerciseTokens(raw: string): string[] {
  const normalized = normalizeExerciseText(raw);
  if (!normalized) return [];
  return normalized.split(' ').filter(Boolean);
}

function singularizePhrase(normalized: string): string {
  if (!normalized) return '';
  return normalized
    .split(' ')
    .filter(Boolean)
    .map(singularizeExerciseToken)
    .join(' ');
}

function compactText(normalized: string): string {
  return normalized.replace(/\s+/g, '');
}

function cleanChallengeTitle(rawTitle: string): string {
  const tokens = normalizeExerciseTokens(rawTitle).filter(
    (tok) => !/^\d+$/.test(tok) && !TITLE_STOPWORDS.has(tok),
  );
  return tokens.join(' ');
}

function getSearchableTerms(exercise: ExerciseDefinition): string[] {
  const terms = new Set<string>();
  const add = (val: string) => {
    const norm = normalizeExerciseText(val);
    if (norm) terms.add(norm);
  };

  add(exercise.id);
  add(exercise.name);
  const normUnit = normalizeExerciseText(exercise.default_unit);
  if (normUnit && !GENERIC_UNITS.has(normUnit)) {
    add(exercise.default_unit);
  }
  for (const alias of exercise.aliases) {
    add(alias);
  }
  return Array.from(terms);
}

export function getCanonicalExerciseById(
  id: string | null | undefined,
  catalog: ExerciseDefinition[] = CANONICAL_EXERCISES,
): ExerciseDefinition | null {
  if (!id) return null;
  const trimmed = id.trim();
  if (!trimmed) return null;
  const direct = catalog.find((ex) => ex.id === trimmed);
  if (direct) return direct;
  const lower = trimmed.toLowerCase();
  return catalog.find((ex) => ex.id.toLowerCase() === lower) ?? null;
}

export interface ResolveExerciseInput {
  exercise_id?: string | null;
  title?: string | null;
  unit?: string | null;
  category?: Challenge['category'] | string | null;
  type?: ChallengeType | null;
}

function containsWholePhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  return ` ${haystack} `.includes(` ${needle} `);
}

/**
 * Rattache un défi (avec ou sans exercise_id) à son exercice canonique du catalogue.
 * Permet d'éviter les doublons d'orthographe ("pompe", "Pompes", "push-ups", "pushups" -> pushups)
 * et de réconcilier automatiquement les anciens défis/logs créés avant le catalogue.
 */
export function resolveCanonicalExercise(
  input: ResolveExerciseInput,
  catalog: ExerciseDefinition[] = CANONICAL_EXERCISES,
): ExerciseDefinition | null {
  // 1. Correspondance directe par exercise_id si renseigné
  if (input.exercise_id) {
    const byId = getCanonicalExerciseById(input.exercise_id, catalog);
    if (byId) return byId;
  }

  // 2. Exclure les types ou catégories incompatibles avec un exercice sport
  if (input.type === 'boolean' || input.type === 'photo_periodic') {
    return null;
  }
  if (input.category === 'gaming' || input.category === 'fun') {
    return null;
  }

  const rawTitle = input.title?.trim() ?? '';
  const rawUnit = input.unit?.trim() ?? '';
  const normTitle = normalizeExerciseText(rawTitle);
  const cleanedTitle = cleanChallengeTitle(rawTitle);
  const singTitle = singularizePhrase(normTitle);
  const singCleanedTitle = singularizePhrase(cleanedTitle);
  const compactCleanedTitle = compactText(cleanedTitle);
  const compactSingCleanedTitle = singularizeExerciseToken(compactText(singCleanedTitle));

  const normUnit = normalizeExerciseText(rawUnit);
  const isSpecificUnit = Boolean(normUnit) && !GENERIC_UNITS.has(normUnit);
  const singUnit = isSpecificUnit ? singularizePhrase(normUnit) : '';
  const compactUnit = isSpecificUnit ? compactText(normUnit) : '';
  const compactSingUnit = isSpecificUnit ? singularizeExerciseToken(compactText(singUnit)) : '';

  if (!normTitle && !isSpecificUnit) {
    return null;
  }

  let bestMatch: { exercise: ExerciseDefinition; score: number } | null = null;

  for (const exercise of catalog) {
    const terms = getSearchableTerms(exercise);
    const typeBonus = input.type && exercise.default_type === input.type ? 15 : 0;
    let exerciseBestScore = 0;

    for (const term of terms) {
      const singTerm = singularizePhrase(term);
      const compactTerm = compactText(term);
      const compactSingTerm = singularizeExerciseToken(compactText(singTerm));
      const lengthBonus = Math.min(40, term.length);

      // Correspondance exacte sur le titre normalisé ou nettoyé
      if (
        (normTitle && (normTitle === term || singTitle === singTerm)) ||
        (cleanedTitle &&
          (cleanedTitle === term ||
            singCleanedTitle === singTerm ||
            compactCleanedTitle === compactTerm ||
            compactSingCleanedTitle === compactSingTerm))
      ) {
        exerciseBestScore = Math.max(exerciseBestScore, 400 + lengthBonus + typeBonus);
        continue;
      }

      // Correspondance exacte sur l'unité spécifique
      if (
        isSpecificUnit &&
        (normUnit === term ||
          singUnit === singTerm ||
          compactUnit === compactTerm ||
          compactSingUnit === compactSingTerm)
      ) {
        exerciseBestScore = Math.max(exerciseBestScore, 340 + lengthBonus + typeBonus);
        continue;
      }

      // Correspondance par expression entière dans le titre (ex: "15 min de gainage", "100 pompes (gage)")
      if (
        normTitle &&
        (containsWholePhrase(normTitle, term) ||
          containsWholePhrase(singTitle, singTerm) ||
          (compactTerm.length >= 5 &&
            (containsWholePhrase(normTitle, compactTerm) ||
              containsWholePhrase(singTitle, compactSingTerm))))
      ) {
        exerciseBestScore = Math.max(exerciseBestScore, 240 + lengthBonus + typeBonus);
        continue;
      }

      // Correspondance par expression entière dans l'unité spécifique
      if (
        isSpecificUnit &&
        (containsWholePhrase(normUnit, term) || containsWholePhrase(singUnit, singTerm))
      ) {
        exerciseBestScore = Math.max(exerciseBestScore, 180 + lengthBonus + typeBonus);
      }
    }

    if (exerciseBestScore > 0) {
      if (
        !bestMatch ||
        exerciseBestScore > bestMatch.score ||
        (exerciseBestScore === bestMatch.score &&
          exercise.sort_order < bestMatch.exercise.sort_order)
      ) {
        bestMatch = { exercise, score: exerciseBestScore };
      }
    }
  }

  return bestMatch?.exercise ?? null;
}

interface QueryForms {
  norm: string;
  sing: string;
  compact: string;
  compactSing: string;
  tokens: string[];
  singTokens: string[];
}

function buildQueryForms(raw: string): QueryForms | null {
  const norm = normalizeExerciseText(raw);
  if (!norm) return null;
  const sing = singularizePhrase(norm);
  const compact = compactText(norm);
  const compactSing = singularizeExerciseToken(compactText(sing));
  const tokens = norm.split(' ').filter(Boolean);
  return {
    norm,
    sing,
    compact,
    compactSing,
    tokens,
    singTokens: tokens.map(singularizeExerciseToken),
  };
}

type MatchKind = 'exact' | 'prefix' | 'substring' | 'multiword' | null;

function matchNormalizedTerm(rawTerm: string, q: QueryForms): MatchKind {
  const norm = normalizeExerciseText(rawTerm);
  if (!norm) return null;
  const sing = singularizePhrase(norm);
  const compact = compactText(norm);
  const compactSing = singularizeExerciseToken(compactText(sing));

  if (
    norm === q.norm ||
    sing === q.sing ||
    compact === q.compact ||
    compactSing === q.compactSing
  ) {
    return 'exact';
  }
  if (
    norm.startsWith(q.norm) ||
    sing.startsWith(q.sing) ||
    compact.startsWith(q.compact) ||
    compactSing.startsWith(q.compactSing)
  ) {
    return 'prefix';
  }
  if (
    norm.includes(q.norm) ||
    sing.includes(q.sing) ||
    compact.includes(q.compact) ||
    compactSing.includes(q.compactSing)
  ) {
    return 'substring';
  }
  if (
    q.tokens.length > 1 &&
    q.tokens.every((tok, idx) => norm.includes(tok) || sing.includes(q.singTokens[idx]))
  ) {
    return 'multiword';
  }
  return null;
}

const NAME_MATCH_SCORE: Record<Exclude<MatchKind, null>, number> = {
  exact: 1000,
  prefix: 850,
  substring: 500,
  multiword: 300,
};

const ALIAS_MATCH_SCORE: Record<Exclude<MatchKind, null>, number> = {
  exact: 750,
  prefix: 650,
  substring: 400,
  multiword: 300,
};

/**
 * Retourne l'alias correspondant lorsque la recherche matche un exercice via un alias
 * plutôt que via son nom principal (ex. requête "plan" -> "planche" pour Gainage).
 */
export function findMatchedExerciseAlias(
  exercise: ExerciseDefinition,
  query: string,
): string | null {
  const q = buildQueryForms(query);
  if (!q) return null;

  // Si le nom principal correspond déjà, inutile d'afficher un alias secondaire
  if (matchNormalizedTerm(exercise.name, q) !== null) {
    return null;
  }

  const normName = normalizeExerciseText(exercise.name);
  let bestAlias: { alias: string; score: number } | null = null;

  for (const alias of exercise.aliases) {
    const normAlias = normalizeExerciseText(alias);
    if (!normAlias || normAlias === normName) continue;
    const kind = matchNormalizedTerm(alias, q);
    if (!kind) continue;
    const score = ALIAS_MATCH_SCORE[kind];
    if (!bestAlias || score > bestAlias.score) {
      bestAlias = { alias, score };
    }
  }

  if (bestAlias) {
    return bestAlias.alias;
  }

  // Correspondance multi-mots répartie entre le nom et un alias (ex. "gainage planche")
  if (q.tokens.length > 1) {
    const singName = singularizePhrase(normName);
    for (const alias of exercise.aliases) {
      const normAlias = normalizeExerciseText(alias);
      if (!normAlias || normAlias === normName) continue;
      const combined = `${normName} ${normAlias}`;
      const singCombined = `${singName} ${singularizePhrase(normAlias)}`;
      if (
        q.tokens.every(
          (tok, idx) => combined.includes(tok) || singCombined.includes(q.singTokens[idx]),
        )
      ) {
        return alias;
      }
    }
  }

  return null;
}

/**
 * Filtre et classe les exercices du catalogue en temps réel dès la première lettre tapée :
 * match exact nom > préfixe du nom > match exact alias > préfixe d'alias >
 * sous-chaîne dans le nom > sous-chaîne dans un alias > correspondance multi-mots,
 * départagé par sort_order.
 */
export function searchExercises(
  query: string,
  catalog: ExerciseDefinition[] = CANONICAL_EXERCISES,
): ExerciseDefinition[] {
  const sortedCatalog = [...catalog].sort((a, b) => a.sort_order - b.sort_order);
  const q = buildQueryForms(query);
  if (!q) return sortedCatalog;

  const scored: { exercise: ExerciseDefinition; score: number }[] = [];

  for (const exercise of sortedCatalog) {
    let score = 0;

    const nameKind = matchNormalizedTerm(exercise.name, q);
    if (nameKind) {
      score = Math.max(score, NAME_MATCH_SCORE[nameKind]);
    }

    for (const alias of exercise.aliases) {
      const aliasKind = matchNormalizedTerm(alias, q);
      if (aliasKind) {
        score = Math.max(score, ALIAS_MATCH_SCORE[aliasKind]);
      }
    }

    if (score === 0 && q.tokens.length > 1) {
      const combined = normalizeExerciseText([exercise.name, ...exercise.aliases].join(' '));
      const singCombined = singularizePhrase(combined);
      if (
        q.tokens.every(
          (tok, idx) => combined.includes(tok) || singCombined.includes(q.singTokens[idx]),
        )
      ) {
        score = 300;
      }
    }

    if (score > 0) {
      scored.push({ exercise, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.exercise.sort_order - b.exercise.sort_order)
    .map((item) => item.exercise);
}

export interface ExerciseUsageStat {
  exercise: ExerciseDefinition;
  sessionCount: number;
  logCount: number;
  totalValue: number;
  kind: 'counter' | 'timer';
  unit: string;
  lastPerformedAt: string | null;
}

/**
 * Classe les exercices canoniques les plus pratiqués par un utilisateur
 * d'après son historique réel de sessions et logs actifs (soft-deleted ignorés).
 */
export function getMostUsedExercises(
  userId: string,
  bundles: SessionBundle[],
  catalog: ExerciseDefinition[] = CANONICAL_EXERCISES,
): ExerciseUsageStat[] {
  const map = new Map<
    string,
    {
      exercise: ExerciseDefinition;
      sessionIds: Set<string>;
      logCount: number;
      totalValue: number;
      lastPerformedAt: string | null;
    }
  >();

  for (const bundle of bundles) {
    const challengeById = new Map(bundle.challenges.map((c) => [c.id, c]));
    for (const log of bundle.logs) {
      if (log.deleted_at !== null) continue;
      if (log.user_id !== userId) continue;

      const value = Math.max(0, Number(log.delta_value));
      if (!Number.isFinite(value) || value <= 0) continue;

      const challenge = challengeById.get(log.challenge_id);
      if (!challenge || (challenge.type !== 'counter' && challenge.type !== 'timer')) continue;

      const resolved = resolveCanonicalExercise(
        {
          exercise_id: challenge.exercise_id,
          title: challenge.title,
          unit: challenge.unit,
          category: challenge.category,
          type: challenge.type,
        },
        catalog,
      );
      if (!resolved) continue;

      const existing = map.get(resolved.id);
      if (!existing) {
        map.set(resolved.id, {
          exercise: resolved,
          sessionIds: new Set([bundle.session.id]),
          logCount: 1,
          totalValue: value,
          lastPerformedAt: log.created_at,
        });
      } else {
        existing.sessionIds.add(bundle.session.id);
        existing.logCount += 1;
        existing.totalValue += value;
        if (
          !existing.lastPerformedAt ||
          new Date(log.created_at).getTime() > new Date(existing.lastPerformedAt).getTime()
        ) {
          existing.lastPerformedAt = log.created_at;
        }
      }
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      exercise: entry.exercise,
      sessionCount: entry.sessionIds.size,
      logCount: entry.logCount,
      totalValue: Math.round(entry.totalValue),
      kind: entry.exercise.default_type,
      unit: entry.exercise.default_type === 'timer' ? 's' : entry.exercise.default_unit,
      lastPerformedAt: entry.lastPerformedAt,
    }))
    .sort((a, b) => {
      if (b.sessionCount !== a.sessionCount) return b.sessionCount - a.sessionCount;
      if (b.logCount !== a.logCount) return b.logCount - a.logCount;
      if (b.totalValue !== a.totalValue) return b.totalValue - a.totalValue;
      const aTime = a.lastPerformedAt ? new Date(a.lastPerformedAt).getTime() : 0;
      const bTime = b.lastPerformedAt ? new Date(b.lastPerformedAt).getTime() : 0;
      if (bTime !== aTime) return bTime - aTime;
      return a.exercise.sort_order - b.exercise.sort_order;
    });
}

/**
 * Construit une clé de dédoublonnage normalisée pour un exercice personnalisé hors catalogue
 * (gère casse, accents et singulier/pluriel simple).
 */
export function buildCustomExerciseKey(kind: 'counter' | 'timer', rawLabel: string): string {
  const norm = normalizeExerciseText(rawLabel);
  const sing = singularizePhrase(norm);
  return `custom:${kind}:${sing || 'autre'}`;
}
