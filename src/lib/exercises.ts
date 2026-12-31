import type { Challenge, ChallengeType, ExerciseDefinition, SessionBundle } from '../types';

export const CANONICAL_EXERCISES: ExerciseDefinition[] = [
  {
    id: 'pushups',
    name: 'Pompes',
    default_unit: 'pompes',
    default_type: 'counter',
    default_quick_steps: [5, 10, 20, 50],
    aliases: [
      'pompe',
      'pompes',
      'pushup',
      'pushups',
      'push-up',
      'push-ups',
      'push up',
      'push ups',
      'pompes classiques',
      'pompes diamant',
      'pompes inclinees',
    ],
    sort_order: 1,
  },
  {
    id: 'squats',
    name: 'Squats',
    default_unit: 'squats',
    default_type: 'counter',
    default_quick_steps: [10, 20, 25, 50],
    aliases: [
      'squat',
      'squats',
      'air squat',
      'air squats',
      'squat saute',
      'squats sautes',
      'jump squat',
      'jump squats',
      'flexion',
      'flexions',
    ],
    sort_order: 2,
  },
  {
    id: 'pullups',
    name: 'Tractions',
    default_unit: 'tractions',
    default_type: 'counter',
    default_quick_steps: [1, 2, 5, 10],
    aliases: [
      'traction',
      'tractions',
      'pullup',
      'pullups',
      'pull-up',
      'pull-ups',
      'pull up',
      'pull ups',
      'chinup',
      'chinups',
      'chin-up',
      'chin-ups',
      'chin up',
      'chin ups',
    ],
    sort_order: 3,
  },
  {
    id: 'plank',
    name: 'Gainage',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [30, 60, 120],
    aliases: [
      'gainage',
      'planche',
      'plank',
      'planks',
      'gainage ventral',
      'gainage lateral',
      'gainage abdo',
      'gainage abdos',
    ],
    sort_order: 4,
  },
  {
    id: 'wall_sit',
    name: 'Chaise',
    default_unit: 'min',
    default_type: 'timer',
    default_quick_steps: [30, 60, 120],
    aliases: [
      'chaise',
      'chaise murale',
      'la chaise',
      'wall sit',
      'wall sits',
      'wallsit',
      'wall-sit',
      'wall-sits',
    ],
    sort_order: 5,
  },
  {
    id: 'crunches',
    name: 'Abdos',
    default_unit: 'abdos',
    default_type: 'counter',
    default_quick_steps: [10, 20, 30, 50],
    aliases: [
      'abdo',
      'abdos',
      'abdominaux',
      'abdominal',
      'crunch',
      'crunchs',
      'crunches',
      'abs',
    ],
    sort_order: 6,
  },
  {
    id: 'burpees',
    name: 'Burpees',
    default_unit: 'burpees',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 20],
    aliases: ['burpee', 'burpees', 'burpie', 'burpies'],
    sort_order: 7,
  },
  {
    id: 'lunges',
    name: 'Fentes',
    default_unit: 'fentes',
    default_type: 'counter',
    default_quick_steps: [10, 20, 40],
    aliases: [
      'fente',
      'fentes',
      'fentes alternees',
      'fentes avant',
      'fentes sautees',
      'lunge',
      'lunges',
    ],
    sort_order: 8,
  },
  {
    id: 'dips',
    name: 'Dips',
    default_unit: 'dips',
    default_type: 'counter',
    default_quick_steps: [5, 10, 15, 25],
    aliases: ['dip', 'dips', 'dips triceps', 'triceps dips'],
    sort_order: 9,
  },
  {
    id: 'jumping_jacks',
    name: 'Jumping Jacks',
    default_unit: 'sauts',
    default_type: 'counter',
    default_quick_steps: [20, 50, 100],
    aliases: [
      'jumping jack',
      'jumping jacks',
      'jumping-jack',
      'jumping-jacks',
      'jumpingjack',
      'jumpingjacks',
      'sauts en etoile',
      'saut en etoile',
    ],
    sort_order: 10,
  },
  {
    id: 'jump_rope',
    name: 'Corde à sauter',
    default_unit: 'sauts',
    default_type: 'counter',
    default_quick_steps: [25, 50, 100, 200],
    aliases: [
      'corde a sauter',
      'corde',
      'sauts corde',
      'saut corde',
      'sauts a la corde',
      'saut a la corde',
      'jump rope',
      'jumprope',
      'jump-rope',
      'skipping',
      'skipping rope',
      'double under',
      'double unders',
    ],
    sort_order: 11,
  },
  {
    id: 'sit_ups',
    name: 'Sit-ups',
    default_unit: 'sit-ups',
    default_type: 'counter',
    default_quick_steps: [10, 20, 30, 50],
    aliases: [
      'situp',
      'situps',
      'sit-up',
      'sit-ups',
      'sit up',
      'sit ups',
      'releve de buste',
      'releves de buste',
    ],
    sort_order: 12,
  },
  {
    id: 'mountain_climbers',
    name: 'Mountain Climbers',
    default_unit: 'reps',
    default_type: 'counter',
    default_quick_steps: [10, 20, 40, 50],
    aliases: [
      'mountain climber',
      'mountain climbers',
      'mountain-climber',
      'mountain-climbers',
      'mountainclimber',
      'mountainclimbers',
      'grimpeur',
      'grimpeurs',
    ],
    sort_order: 13,
  },
  {
    id: 'high_knees',
    name: 'Montées de genoux',
    default_unit: 'montées',
    default_type: 'counter',
    default_quick_steps: [20, 40, 60, 100],
    aliases: [
      'montee de genou',
      'montee de genoux',
      'montees de genoux',
      'genoux hauts',
      'high knee',
      'high knees',
      'high-knee',
      'high-knees',
    ],
    sort_order: 14,
  },
  {
    id: 'running',
    name: 'Course à pied',
    default_unit: 'km',
    default_type: 'counter',
    default_quick_steps: [1, 2, 3, 5],
    aliases: [
      'course',
      'course a pied',
      'courir',
      'footing',
      'jogging',
      'running',
      'run',
      'runs',
      'tapis de course',
      'course en relais',
    ],
    sort_order: 15,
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
  const compactSingCleanedTitle = compactText(singCleanedTitle);

  const normUnit = normalizeExerciseText(rawUnit);
  const isSpecificUnit = Boolean(normUnit) && !GENERIC_UNITS.has(normUnit);
  const singUnit = isSpecificUnit ? singularizePhrase(normUnit) : '';
  const compactUnit = isSpecificUnit ? compactText(normUnit) : '';
  const compactSingUnit = isSpecificUnit ? compactText(singUnit) : '';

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
      const compactSingTerm = compactText(singTerm);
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

/**
 * Filtre et trie les exercices du catalogue pour l'autocomplétion.
 */
export function searchExercises(
  query: string,
  catalog: ExerciseDefinition[] = CANONICAL_EXERCISES,
): ExerciseDefinition[] {
  const sortedCatalog = [...catalog].sort((a, b) => a.sort_order - b.sort_order);
  const normQuery = normalizeExerciseText(query);
  if (!normQuery) return sortedCatalog;

  const singQuery = singularizePhrase(normQuery);
  const compactQuery = compactText(normQuery);
  const queryTokens = normQuery.split(' ').filter(Boolean);

  const scored: { exercise: ExerciseDefinition; score: number }[] = [];

  for (const exercise of sortedCatalog) {
    const normName = normalizeExerciseText(exercise.name);
    const terms = getSearchableTerms(exercise);
    let score = 0;

    if (normName === normQuery) {
      score = 1000;
    } else if (normName.startsWith(normQuery)) {
      score = 850;
    } else {
      for (const term of terms) {
        const singTerm = singularizePhrase(term);
        const compactTerm = compactText(term);
        if (term === normQuery || singTerm === singQuery || compactTerm === compactQuery) {
          score = Math.max(score, 900);
        } else if (
          term.startsWith(normQuery) ||
          singTerm.startsWith(singQuery) ||
          compactTerm.startsWith(compactQuery)
        ) {
          score = Math.max(score, 700);
        } else if (
          term.includes(normQuery) ||
          singTerm.includes(singQuery) ||
          compactTerm.includes(compactQuery)
        ) {
          score = Math.max(score, 500);
        } else if (
          queryTokens.length > 1 &&
          queryTokens.every((tok) => term.includes(tok) || singTerm.includes(singularizeExerciseToken(tok)))
        ) {
          score = Math.max(score, 400);
        }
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
