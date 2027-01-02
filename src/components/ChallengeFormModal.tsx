import { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckSquare,
  ChevronDown,
  Hash,
  Info,
  Loader2,
  Timer,
  X,
} from 'lucide-react';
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

interface ChallengeFormModalProps {
  open: boolean;
  mode?: SessionMode;
  sessionMode?: SessionMode;
  sessionDurationSeconds: number;
  initialChallenge?: CreateChallengeDraft | null;
  existingLogsCount?: number;
  exercises?: ExerciseDefinition[];
  mostUsedExercises?: ExerciseUsageStat[];
  onClose: () => void;
  onSubmit: (draft: CreateChallengeDraft) => Promise<void>;
}

const TYPE_OPTIONS: { value: ChallengeType; label: string; icon: typeof CheckSquare }[] = [
  { value: 'counter', label: 'Compteur', icon: Hash },
  { value: 'timer', label: 'Chrono', icon: Timer },
  { value: 'boolean', label: 'Validation', icon: CheckSquare },
  { value: 'photo_periodic', label: 'Photo / h', icon: Camera },
];

function getTypeLabel(type: ChallengeType): string {
  return TYPE_OPTIONS.find((opt) => opt.value === type)?.label ?? type;
}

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
  const [category, setCategory] = useState<'sport' | 'gaming' | 'fun' | 'other'>(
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

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSelectExercise = (exercise: ExerciseDefinition) => {
    if (submitting) return;
    setError(null);
    setExerciseId(exercise.id);
    setTitle(exercise.name);
    setType(exercise.default_type);
    setUnit(exercise.default_unit);
    setQuickSteps(exercise.default_quick_steps.join(', '));
    if (exercise.default_type === 'timer') {
      if (type !== 'timer') setTargetInput('15');
    } else if (type !== 'counter') {
      setTargetInput('100');
    }
    if (pointsInput.trim() === '' || pointsInput.trim() === '0' || Number(pointsInput) <= 0) {
      setPointsInput('100');
    }
  };

  const handleTypeChange = (next: ChallengeType) => {
    if (next === type || submitting) return;
    setError(null);
    setType(next);

    if (next === 'boolean' || next === 'photo_periodic') {
      setExerciseId(null);
    }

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
      if (
        !pointsInput.trim() ||
        pointsInput.trim() === '0' ||
        !Number.isFinite(parsedPts) ||
        parsedPts <= 0
      ) {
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
      if (lower.includes('bouton') || (isCoopMode && lower.includes('points'))) {
        setAdvancedOpen(true);
      }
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
        {/* Sticky header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline px-5 py-4">
          <div>
            <h2 id={titleId} className="font-display text-lg font-bold tracking-tight text-ink">
              {isEditing ? 'Modifier le défi' : 'Nouveau défi'}
            </h2>
            <p className="text-xs text-ink-secondary">
              {isEditing
                ? 'Ajuste les paramètres du défi en direct.'
                : 'Choisis un compteur, un chrono, une validation ou un suivi photo.'}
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

        {/* Scrollable form body + sticky footer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
            {/* Type selector */}
            <div>
              <label className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Type de défi
              </label>
              <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TYPE_OPTIONS.map(({ value, label, icon: Icon }) => {
                  const active = type === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleTypeChange(value)}
                      className={`flex flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'border-sage/45 bg-sage-soft text-sage'
                          : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Warning if changing type on a challenge that already has logs */}
            {isTypeChangedWithLogs && initialChallenge && (
              <div className="flex items-start gap-2.5 rounded-lg border border-copper/45 bg-copper-soft px-3.5 py-2.5 text-xs text-ink">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-copper" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-copper">
                    Attention : ce défi a déjà {existingLogsCount} entrée
                    {existingLogsCount > 1 ? 's' : ''}
                  </p>
                  <p className="text-[11px] leading-relaxed text-ink-secondary">
                    Passer de « {getTypeLabel(initialChallenge.type)} » à « {getTypeLabel(type)} »
                    conserve les entrées existantes, mais leurs valeurs seront interprétées dans le
                    nouveau format.
                  </p>
                </div>
              </div>
            )}

            {/* Reassurance info when editing a challenge with logs without changing type */}
            {isEditing && existingLogsCount > 0 && !isTypeChangedWithLogs && (
              <div className="flex items-center gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-[11px] text-ink-secondary">
                <Info className="h-3.5 w-3.5 shrink-0 text-sage" />
                <span>
                  {existingLogsCount} entrée{existingLogsCount > 1 ? 's' : ''} déjà enregistrée
                  {existingLogsCount > 1 ? 's' : ''} — la progression est conservée en direct.
                </span>
              </div>
            )}

            {/* Exercice sport unifié ou Titre classique */}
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

            {/* Scope + Category */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="challenge-scope-select"
                  className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                >
                  Portée
                </label>
                <select
                  id="challenge-scope-select"
                  value={scope}
                  disabled={submitting}
                  onChange={(e) => setScope(e.target.value as ChallengeScope)}
                  className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2.5 text-xs text-ink focus:border-copper/60 focus:outline-none disabled:opacity-60"
                >
                  <option value="individual">Par personne</option>
                  <option value="collective">Collectif</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="challenge-category-select"
                  className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                >
                  Catégorie
                </label>
                <select
                  id="challenge-category-select"
                  value={category}
                  disabled={submitting}
                  onChange={(e) => {
                    const nextCategory = e.target.value as 'sport' | 'gaming' | 'fun' | 'other';
                    setCategory(nextCategory);
                    if (nextCategory !== 'sport') {
                      setExerciseId(null);
                    }
                  }}
                  className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-3 py-2.5 text-xs text-ink focus:border-copper/60 focus:outline-none disabled:opacity-60"
                >
                  <option value="sport">Sport</option>
                  <option value="gaming">Gaming</option>
                  <option value="fun">Fun / Photo</option>
                  <option value="other">Autre</option>
                </select>
              </div>
            </div>

            {/* Type-specific fields */}
            {type !== 'boolean' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="challenge-target-input"
                    className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    {type === 'timer'
                      ? 'Objectif (minutes)'
                      : type === 'photo_periodic'
                        ? 'Nombre de photos'
                        : 'Objectif'}
                  </label>
                  <input
                    id="challenge-target-input"
                    type="text"
                    inputMode={type === 'photo_periodic' ? 'numeric' : 'decimal'}
                    value={targetInput}
                    disabled={submitting}
                    onChange={(e) => {
                      setTargetInput(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={type === 'timer' ? '15' : type === 'photo_periodic' ? '10' : '100'}
                    className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 font-mono-num text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60"
                  />
                </div>

                {type === 'counter' && (
                  <div>
                    <label
                      htmlFor="challenge-unit-input"
                      className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                    >
                      Unité
                    </label>
                    <input
                      id="challenge-unit-input"
                      type="text"
                      maxLength={32}
                      value={unit}
                      disabled={submitting}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="pompes, wins, km..."
                      className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                )}

                {type === 'photo_periodic' && (
                  <div>
                    <label
                      htmlFor="challenge-interval-input"
                      className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                    >
                      Intervalle (min)
                    </label>
                    <input
                      id="challenge-interval-input"
                      type="text"
                      inputMode="numeric"
                      value={intervalInput}
                      disabled={submitting}
                      onChange={(e) => {
                        setIntervalInput(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="60"
                      className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 font-mono-num text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                )}
              </div>
            )}

            {type !== 'photo_periodic' && !isCoopMode && (
              <div>
                <label
                  htmlFor="challenge-points-input"
                  className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                >
                  Points attribués
                </label>
                <input
                  id="challenge-points-input"
                  type="text"
                  inputMode="numeric"
                  value={pointsInput}
                  disabled={submitting}
                  onChange={(e) => {
                    setPointsInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="100"
                  className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2 font-mono-num text-sm text-copper placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60"
                />
              </div>
            )}

            {type === 'photo_periodic' && (
              <div className="flex items-start gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-[11px] text-ink-secondary">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
                <span>
                  Les défis photo/heure ne rapportent pas de points et ne bloquent pas la fin de
                  session.
                </span>
              </div>
            )}

            {(type === 'counter' || (isCoopMode && type !== 'photo_periodic')) && (
              <div className="rounded-lg border border-hairline bg-canvas/55">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  aria-expanded={advancedOpen}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-ink-secondary transition-colors hover:text-ink cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>Options avancées</span>
                    <span className="font-mono-num text-[10px] font-normal text-ink-muted">
                      {type === 'counter' && isCoopMode
                        ? 'Boutons rapides · points'
                        : type === 'counter'
                          ? 'Boutons rapides'
                          : 'Points (optionnel en coop)'}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 ${
                      advancedOpen ? 'rotate-180 text-copper' : ''
                    }`}
                  />
                </button>

                {advancedOpen && (
                  <div className="space-y-3 border-t border-hairline px-3.5 py-3">
                    {type === 'counter' && (
                      <div>
                        <label
                          htmlFor="challenge-steps-input"
                          className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                        >
                          Boutons rapides (séparés par des virgules)
                        </label>
                        <input
                          id="challenge-steps-input"
                          type="text"
                          value={quickSteps}
                          disabled={submitting}
                          onChange={(e) => {
                            setQuickSteps(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="5, 10, 20, 50"
                          className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-surface px-3.5 py-2 font-mono-num text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60"
                        />
                        <p className="mt-1 text-[11px] text-ink-muted">
                          Max 6 valeurs positives. Laisse vide pour utiliser 1, 5, 10, 25.
                        </p>
                      </div>
                    )}

                    {isCoopMode && (
                      <div>
                        <label
                          htmlFor="challenge-points-input"
                          className="block font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted"
                        >
                          Points attribués (masqués en Coop)
                        </label>
                        <input
                          id="challenge-points-input"
                          type="text"
                          inputMode="numeric"
                          value={pointsInput}
                          disabled={submitting}
                          onChange={(e) => {
                            setPointsInput(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="100"
                          className="mt-1.5 w-full rounded-lg border border-hairline-strong bg-surface px-3.5 py-2 font-mono-num text-sm text-copper placeholder:text-ink-muted focus:border-copper/60 focus:outline-none disabled:opacity-60"
                        />
                        <p className="mt-1 text-[11px] text-ink-muted">
                          En mode coopératif seul le 100 % collectif compte. Ces points serviront si
                          tu bascules en compétitif.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-coral/35 bg-coral-soft px-3.5 py-2 text-xs text-coral"
              >
                {error}
              </div>
            )}
          </div>

          {/* Sticky footer */}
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
