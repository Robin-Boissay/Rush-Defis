import { useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangle, Info, Loader2, X } from 'lucide-react';
import type {
  ChallengeScope,
  ChallengeType,
  CreateChallengeDraft,
  ExerciseDefinition,
  SessionBundle,
  SessionMode,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import {
  CANONICAL_EXERCISES,
  getMostUsedExercises,
  type ExerciseUsageStat,
} from '../lib/exercises';
import { validateChallengeForm } from '../lib/challengeValidation';
import { ExercisePicker } from './ExercisePicker';
import {
  ChallengeFormatFields,
  type ChallengeCategory,
} from './challengeForm/ChallengeFormatFields';

interface ChallengeFormModalProps {
  open: boolean;
  mode?: SessionMode;
  sessionMode?: SessionMode;
  isTimeRace?: boolean;
  sessionDurationSeconds: number;
  initialChallenge?: CreateChallengeDraft | null;
  existingLogsCount?: number;
  exercises?: ExerciseDefinition[];
  mostUsedExercises?: ExerciseUsageStat[];
  onClose: () => void;
  onSubmit: (draft: CreateChallengeDraft) => Promise<void>;
}

const TYPE_LABELS: Record<ChallengeType, string> = {
  counter: 'Compteur',
  timer: 'Chrono',
  boolean: 'Validation',
  photo_periodic: 'Photo / h',
};

function getInitialTargetInput(initialChallenge?: CreateChallengeDraft | null): string {
  if (!initialChallenge) return '100';
  if (initialChallenge.type === 'timer') {
    const minutes = Math.round((initialChallenge.target_value / 60) * 10) / 10;
    return String(Math.max(1, minutes));
  }
  return String(Math.max(1, initialChallenge.target_value));
}

function getInitialQuickStepsInput(initialChallenge?: CreateChallengeDraft | null): string {
  return initialChallenge?.quick_steps?.length
    ? initialChallenge.quick_steps.join(', ')
    : '5, 10, 20, 50';
}

export function ChallengeFormModal({
  open,
  mode,
  sessionMode,
  isTimeRace = false,
  sessionDurationSeconds,
  initialChallenge,
  existingLogsCount = 0,
  exercises: exercisesProp,
  mostUsedExercises: mostUsedProp,
  onClose,
  onSubmit,
}: ChallengeFormModalProps) {
  const { profile } = useAuth();
  const titleId = useId();
  const effectiveMode: SessionMode = sessionMode ?? mode ?? 'coop';
  const isCoopMode = effectiveMode === 'coop';
  const defaultHours = Math.max(1, Math.min(100, Math.round(sessionDurationSeconds / 3600)));
  const isEditing = Boolean(initialChallenge);

  const [loadedExercises, setLoadedExercises] = useState<ExerciseDefinition[]>(CANONICAL_EXERCISES);
  const [loadedSessions, setLoadedSessions] = useState<SessionBundle[]>([]);

  const [exerciseId, setExerciseId] = useState<string | null>(
    () => initialChallenge?.exercise_id ?? null,
  );
  const [title, setTitle] = useState(() => initialChallenge?.title ?? '');
  const [category, setCategory] = useState<ChallengeCategory>(
    () => initialChallenge?.category ?? 'sport',
  );
  const [scope, setScope] = useState<ChallengeScope>(() => initialChallenge?.scope ?? 'individual');
  const [type, setType] = useState<ChallengeType>(() => initialChallenge?.type ?? 'counter');
  const [targetInput, setTargetInput] = useState(() => getInitialTargetInput(initialChallenge));
  const [unit, setUnit] = useState(() => initialChallenge?.unit ?? 'pompes');
  const [quickSteps, setQuickSteps] = useState(() => getInitialQuickStepsInput(initialChallenge));
  const [pointsInput, setPointsInput] = useState(() => {
    if (!initialChallenge) return '100';
    if (initialChallenge.type === 'photo_periodic') return '0';
    return String(initialChallenge.points > 0 ? initialChallenge.points : 100);
  });
  const [intervalInput, setIntervalInput] = useState(() =>
    String(initialChallenge?.interval_minutes ?? 60),
  );
  const [formatExpanded, setFormatExpanded] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || (exercisesProp && mostUsedProp)) return;
    let active = true;

    const exPromise = exercisesProp ? Promise.resolve(exercisesProp) : dataService.getExercises();
    const sessPromise =
      mostUsedProp || !profile
        ? Promise.resolve<SessionBundle[]>([])
        : dataService.listMySessions(profile.id);

    Promise.all([exPromise, sessPromise])
      .then(([exList, sessList]) => {
        if (!active) return;
        if (!exercisesProp) setLoadedExercises(exList);
        if (!mostUsedProp) setLoadedSessions(sessList);
      })
      .catch(() => {
        // Fallback silencieux sur le catalogue local
      });

    return () => {
      active = false;
    };
  }, [open, exercisesProp, mostUsedProp, profile]);

  const catalogExercises = exercisesProp ?? loadedExercises;
  const mostUsedExercises = useMemo(() => {
    if (mostUsedProp) return mostUsedProp;
    if (!profile) return [];
    return getMostUsedExercises(profile.id, loadedSessions, catalogExercises);
  }, [mostUsedProp, profile, loadedSessions, catalogExercises]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, submitting, onClose]);

  if (!open) return null;

  const isTypeChangedWithLogs =
    isEditing && existingLogsCount > 0 && initialChallenge && type !== initialChallenge.type;
  const isSportUnified = category === 'sport' && (type === 'counter' || type === 'timer');
  const canCollapseFormat = exerciseId !== null && isSportUnified;

  const handleClose = () => {
    if (!submitting) onClose();
  };

  const handleSelectExercise = (exercise: ExerciseDefinition) => {
    if (submitting) return;
    setError(null);
    setExerciseId(exercise.id);
    setTitle(exercise.name);
    setCategory('sport');
    setType(exercise.default_type);
    setUnit(exercise.default_unit);
    setQuickSteps(exercise.default_quick_steps.join(', '));
    setFormatExpanded(false);
    if (exercise.default_type === 'timer') {
      if (type !== 'timer') setTargetInput('15');
    } else if (type !== 'counter') {
      setTargetInput('100');
    }
    if (!pointsInput.trim() || pointsInput.trim() === '0' || Number(pointsInput) <= 0) {
      setPointsInput('100');
    }
  };

  const handleCategoryChange = (nextCategory: ChallengeCategory) => {
    setCategory(nextCategory);
    if (nextCategory !== 'sport') setExerciseId(null);
  };

  const handleTypeChange = (next: ChallengeType) => {
    if (next === type || submitting) return;
    setError(null);
    setType(next);

    if (next === 'boolean' || next === 'photo_periodic') setExerciseId(null);

    if (initialChallenge && next === initialChallenge.type) {
      setTargetInput(getInitialTargetInput(initialChallenge));
      setUnit(initialChallenge.unit);
      setScope(initialChallenge.scope);
      setQuickSteps(getInitialQuickStepsInput(initialChallenge));
      setIntervalInput(String(initialChallenge.interval_minutes ?? 60));
      setExerciseId(initialChallenge.exercise_id ?? null);
      setPointsInput(
        initialChallenge.type === 'photo_periodic'
          ? '0'
          : String(initialChallenge.points > 0 ? initialChallenge.points : 100),
      );
      return;
    }

    if (next !== 'photo_periodic') {
      const parsedPts = Number(pointsInput.trim());
      if (!pointsInput.trim() || !Number.isFinite(parsedPts) || parsedPts <= 0) {
        setPointsInput('100');
      }
    }

    if (next === 'timer') {
      setTargetInput('15');
      setUnit('min');
    } else if (next === 'photo_periodic') {
      setTargetInput(String(defaultHours));
      setUnit('photos');
      setScope('collective');
      setIntervalInput('60');
    } else if (next === 'counter') {
      setTargetInput('100');
      setUnit((curr) => (curr && curr !== 'min' && curr !== 'photos' ? curr : 'reps'));
    } else {
      setTargetInput('1');
      setUnit('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const validation = validateChallengeForm({
      id: initialChallenge?.id,
      exercise_id: category === 'sport' ? exerciseId : null,
      title,
      category,
      scope,
      type,
      targetInput,
      unit,
      quickStepsInput: quickSteps,
      pointsInput,
      intervalInput,
      mode: effectiveMode,
      fallbackPoints: initialChallenge?.points ?? 100,
    });

    if (!validation.ok) {
      const lower = validation.error.toLowerCase();
      if (lower.includes('bouton') || lower.includes('points')) setAdvancedOpen(true);
      if (lower.includes('intervalle')) setFormatExpanded(true);
      setError(validation.error);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(validation.draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement du défi.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-2 sm:p-4 backdrop-blur-xs"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="flex w-full max-w-lg max-h-[90dvh] flex-col overflow-hidden rounded-xl border border-hairline-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline px-5 py-4">
          <div>
            <h2 id={titleId} className="font-display text-lg font-bold tracking-tight text-ink">
              {isEditing ? 'Modifier le défi' : 'Nouveau défi'}
            </h2>
            <p className="text-xs text-ink-secondary">
              {isEditing
                ? 'Ajuste les paramètres du défi en direct.'
                : 'Choisis un exercice puis ajuste l’objectif, ou crée un défi libre.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            className="rounded-lg p-2 text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink disabled:opacity-40 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
            {isTypeChangedWithLogs && initialChallenge && (
              <div className="flex items-start gap-2.5 rounded-lg border border-copper/45 bg-copper-soft px-3.5 py-2.5 text-xs text-ink">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-copper" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-copper">
                    Attention : ce défi a déjà {existingLogsCount} entrée
                    {existingLogsCount > 1 ? 's' : ''}
                  </p>
                  <p className="text-[11px] leading-relaxed text-ink-secondary">
                    Passer de « {TYPE_LABELS[initialChallenge.type]} » à « {TYPE_LABELS[type]} »
                    conserve les entrées existantes, mais leurs valeurs seront interprétées dans le
                    nouveau format.
                  </p>
                </div>
              </div>
            )}

            {isEditing && existingLogsCount > 0 && !isTypeChangedWithLogs && (
              <div className="flex items-center gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-[11px] text-ink-secondary">
                <Info className="h-3.5 w-3.5 shrink-0 text-sage" />
                <span>
                  {existingLogsCount} entrée{existingLogsCount > 1 ? 's' : ''} déjà enregistrée
                  {existingLogsCount > 1 ? 's' : ''} — la progression est conservée en direct.
                </span>
              </div>
            )}

            <div>
              <label
                htmlFor="challenge-title-input"
                className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
              >
                {isSportUnified ? 'Exercice / Titre' : 'Titre'}
              </label>
              <div className="mt-1.5">
                {isSportUnified ? (
                  <ExercisePicker
                    compact
                    unified
                    inputId="challenge-title-input"
                    autoFocus={!isEditing}
                    maxLength={120}
                    placeholder="Rechercher un exercice (pompes, gainage, planche...)"
                    exercises={catalogExercises}
                    mostUsed={mostUsedExercises}
                    selectedExerciseId={exerciseId}
                    value={title}
                    disabled={submitting}
                    onValueChange={(val) => {
                      setTitle(val);
                      if (error) setError(null);
                    }}
                    onSelectExercise={handleSelectExercise}
                    onClearExercise={() => setExerciseId(null)}
                    onUseCustomText={(customTitle) => {
                      setExerciseId(null);
                      setTitle(customTitle);
                      if (error) setError(null);
                    }}
                  />
                ) : (
                  <input
                    id="challenge-title-input"
                    type="text"
                    maxLength={120}
                    value={title}
                    disabled={submitting}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={
                      type === 'timer'
                        ? 'Ex : 15 min gainage'
                        : type === 'photo_periodic'
                          ? 'Ex : 1 photo / heure'
                          : type === 'boolean'
                            ? 'Ex : Finir Minecraft'
                            : 'Ex : 300 abdos, 10 wins Bedwars...'
                    }
                    autoFocus={!isEditing}
                    className="w-full rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60"
                  />
                )}
              </div>
            </div>

            <ChallengeFormatFields
              idPrefix="challenge"
              canCollapse={canCollapseFormat}
              formatExpanded={formatExpanded}
              onToggleFormatExpanded={() => setFormatExpanded((v) => !v)}
              type={type}
              category={category}
              unit={unit}
              targetInput={targetInput}
              scope={scope}
              intervalInput={intervalInput}
              isCoopMode={isCoopMode}
              isTimeRace={isTimeRace}
              advancedOpen={advancedOpen}
              onToggleAdvancedOpen={() => setAdvancedOpen((v) => !v)}
              quickSteps={quickSteps}
              pointsInput={pointsInput}
              disabled={submitting}
              onTypeChange={handleTypeChange}
              onCategoryChange={handleCategoryChange}
              onUnitChange={setUnit}
              onTargetChange={(val) => {
                setTargetInput(val);
                if (error) setError(null);
              }}
              onScopeChange={setScope}
              onIntervalChange={(val) => {
                setIntervalInput(val);
                if (error) setError(null);
              }}
              onQuickStepsChange={(val) => {
                setQuickSteps(val);
                if (error) setError(null);
              }}
              onPointsChange={(val) => {
                setPointsInput(val);
                if (error) setError(null);
              }}
            />

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-coral/35 bg-coral-soft px-3.5 py-2 text-xs text-coral"
              >
                {error}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-hairline bg-surface px-5 py-3.5">
            <button
              type="button"
              disabled={submitting}
              onClick={handleClose}
              className="rounded-lg border border-hairline-strong bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated disabled:opacity-50 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-5 py-2.5 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEditing ? 'Enregistrer' : 'Ajouter le défi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
