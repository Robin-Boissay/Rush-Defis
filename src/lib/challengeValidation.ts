import type {
  ChallengeScope,
  ChallengeType,
  CreateChallengeDraft,
  SessionMode,
} from '../types';
import { resolveCanonicalExercise } from './exercises';

export interface ChallengeFormValues {
  id?: string;
  exercise_id?: string | null;
  title: string;
  category: 'sport' | 'gaming' | 'fun' | 'other';
  scope: ChallengeScope;
  type: ChallengeType;
  targetInput: string;
  unit: string;
  quickStepsInput: string;
  pointsInput: string;
  intervalInput: string;
  mode: SessionMode;
  fallbackPoints?: number;
}

export type ChallengeValidationResult =
  | { ok: true; draft: CreateChallengeDraft }
  | { ok: false; error: string };

const MAX_TITLE_LENGTH = 120;
const MAX_COUNTER_TARGET = 1_000_000;
const MAX_TIMER_MINUTES = 1_440;
const MAX_PHOTO_SLOTS = 100;
const MIN_INTERVAL_MINUTES = 5;
const MAX_INTERVAL_MINUTES = 1_440;
const MIN_POINTS = 10;
const MAX_POINTS = 10_000;
const MAX_QUICK_STEPS = 6;

function parsePositiveNumber(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

function parsePositiveInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

export function validateChallengeForm(values: ChallengeFormValues): ChallengeValidationResult {
  const title = values.title.trim();
  if (!title) {
    return { ok: false, error: 'Indique un titre pour ce défi.' };
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      error: `Le titre est trop long (maximum ${MAX_TITLE_LENGTH} caractères).`,
    };
  }

  let targetValue = 1;
  if (values.type === 'counter') {
    const parsed = parsePositiveNumber(values.targetInput);
    if (parsed === null || parsed > MAX_COUNTER_TARGET) {
      return {
        ok: false,
        error: `Indique un objectif numérique supérieur à 0 (max ${MAX_COUNTER_TARGET.toLocaleString('fr-FR')}).`,
      };
    }
    targetValue = Math.round(parsed * 10) / 10;
    if (targetValue <= 0) {
      return { ok: false, error: 'L’objectif doit être strictement supérieur à 0.' };
    }
  } else if (values.type === 'timer') {
    const parsedMinutes = parsePositiveNumber(values.targetInput);
    if (parsedMinutes === null || parsedMinutes < 1 || parsedMinutes > MAX_TIMER_MINUTES) {
      return {
        ok: false,
        error: `Indique une durée objectif comprise entre 1 et ${MAX_TIMER_MINUTES} minutes.`,
      };
    }
    targetValue = Math.round(parsedMinutes * 60);
  } else if (values.type === 'photo_periodic') {
    const parsedSlots = parsePositiveInteger(values.targetInput);
    if (parsedSlots === null || parsedSlots < 1 || parsedSlots > MAX_PHOTO_SLOTS) {
      return {
        ok: false,
        error: `Indique un nombre entier de photos compris entre 1 et ${MAX_PHOTO_SLOTS}.`,
      };
    }
    targetValue = parsedSlots;
  }

  let intervalMinutes: number | null = null;
  if (values.type === 'photo_periodic') {
    const parsedInterval = parsePositiveInteger(values.intervalInput);
    if (
      parsedInterval === null ||
      parsedInterval < MIN_INTERVAL_MINUTES ||
      parsedInterval > MAX_INTERVAL_MINUTES
    ) {
      return {
        ok: false,
        error: `L’intervalle photo doit être un entier entre ${MIN_INTERVAL_MINUTES} et ${MAX_INTERVAL_MINUTES} minutes.`,
      };
    }
    intervalMinutes = parsedInterval;
  }

  let quickSteps: number[] = [1];
  if (values.type === 'counter') {
    const trimmedSteps = values.quickStepsInput.trim();
    if (!trimmedSteps) {
      quickSteps = [1, 5, 10, 25];
    } else {
      const tokens = trimmedSteps.split(/[,;\s]+/).filter(Boolean);
      const parsedSteps: number[] = [];
      for (const token of tokens) {
        const num = parsePositiveNumber(token);
        if (num === null || num > MAX_COUNTER_TARGET) {
          return {
            ok: false,
            error: `Bouton rapide invalide (« ${token} ») : utilise uniquement des nombres positifs séparés par des virgules.`,
          };
        }
        parsedSteps.push(Math.round(num * 10) / 10);
      }
      const uniqueSteps = Array.from(new Set(parsedSteps));
      if (uniqueSteps.length === 0) {
        quickSteps = [1, 5, 10, 25];
      } else if (uniqueSteps.length > MAX_QUICK_STEPS) {
        return {
          ok: false,
          error: `Indique au maximum ${MAX_QUICK_STEPS} boutons rapides différents.`,
        };
      } else {
        quickSteps = uniqueSteps;
      }
    }
  } else if (values.type === 'timer') {
    quickSteps = [30, 60, 120];
  }

  let points = values.fallbackPoints ?? 100;
  if (values.mode !== 'coop') {
    const parsedPoints = parsePositiveInteger(values.pointsInput);
    if (parsedPoints === null || parsedPoints < MIN_POINTS || parsedPoints > MAX_POINTS) {
      return {
        ok: false,
        error: `Les points doivent être un entier compris entre ${MIN_POINTS} et ${MAX_POINTS.toLocaleString('fr-FR')}.`,
      };
    }
    points = parsedPoints;
  }

  const unit =
    values.type === 'boolean'
      ? ''
      : values.type === 'timer'
        ? 'min'
        : values.type === 'photo_periodic'
          ? 'photos'
          : values.unit.trim().slice(0, 32);

  const exerciseId =
    values.category === 'sport' && (values.type === 'counter' || values.type === 'timer')
      ? values.exercise_id?.trim() ||
        resolveCanonicalExercise({
          title,
          unit,
          category: values.category,
          type: values.type,
        })?.id ||
        null
      : null;

  return {
    ok: true,
    draft: {
      id: values.id,
      exercise_id: exerciseId,
      title,
      category: values.category,
      scope: values.scope,
      type: values.type,
      target_value: targetValue,
      unit,
      quick_steps: quickSteps,
      points,
      interval_minutes: intervalMinutes,
    },
  };
}
