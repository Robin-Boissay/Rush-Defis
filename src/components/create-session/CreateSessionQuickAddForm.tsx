import { useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import { resolveCanonicalExercise, type ExerciseUsageStat } from '../../lib/exercises';
import type {
  ChallengeScope,
  ChallengeType,
  CreateChallengeDraft,
  ExerciseDefinition,
} from '../../types';
import { ExercisePicker } from '../ExercisePicker';

export interface CreateSessionQuickAddFormProps {
  hours: number;
  minutes: number;
  isCoopMode: boolean;
  exercises: ExerciseDefinition[];
  mostUsedExercises: ExerciseUsageStat[];
  onAddChallenge: (draft: CreateChallengeDraft) => void;
}

export function CreateSessionQuickAddForm({
  hours,
  minutes,
  isCoopMode,
  exercises,
  mostUsedExercises,
  onAddChallenge,
}: CreateSessionQuickAddFormProps) {
  const [newExerciseId, setNewExerciseId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'sport' | 'gaming' | 'fun' | 'other'>('sport');
  const [newScope, setNewScope] = useState<ChallengeScope>('individual');
  const [newType, setNewType] = useState<ChallengeType>('counter');
  const [newTarget, setNewTarget] = useState(100);
  const [newUnit, setNewUnit] = useState('pompes');
  const [newQuickSteps, setNewQuickSteps] = useState('5, 10, 20, 50');
  const [newPoints, setNewPoints] = useState(100);
  const [newChallengeAdvancedOpen, setNewChallengeAdvancedOpen] = useState(false);

  const handleSelectCatalogExercise = (exercise: ExerciseDefinition) => {
    setNewExerciseId(exercise.id);
    setNewTitle(exercise.name);
    setNewType(exercise.default_type);
    setNewUnit(exercise.default_unit);
    setNewQuickSteps(exercise.default_quick_steps.join(', '));
    if (exercise.default_type === 'timer') {
      if (newType !== 'timer') setNewTarget(15);
    } else if (newType !== 'counter') {
      setNewTarget(100);
    }
  };

  const handleAddChallenge = () => {
    if (!newTitle.trim()) return;
    const totalHours = Math.max(1, Math.round((hours * 60 + minutes) / 60));
    const parsedSteps = newQuickSteps
      .split(/[,;\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const cleanUnit =
      newType === 'boolean'
        ? ''
        : newType === 'timer'
          ? 'min'
          : newType === 'photo_periodic'
            ? 'photos'
            : newUnit.trim();

    const resolvedExerciseId =
      newCategory === 'sport' && (newType === 'counter' || newType === 'timer')
        ? newExerciseId ||
          resolveCanonicalExercise(
            {
              title: newTitle.trim(),
              unit: cleanUnit,
              category: newCategory,
              type: newType,
            },
            exercises,
          )?.id ||
          null
        : null;

    const draft: CreateChallengeDraft = {
      exercise_id: resolvedExerciseId,
      title: newTitle.trim(),
      category: newCategory,
      scope: newScope,
      type: newType,
      target_value:
        newType === 'boolean'
          ? 1
          : newType === 'timer'
            ? Math.max(1, newTarget) * 60 // saisie en minutes -> stocké en secondes
            : newType === 'photo_periodic'
              ? Math.max(1, newTarget || totalHours)
              : Math.max(1, newTarget),
      unit: cleanUnit,
      quick_steps:
        newType === 'counter'
          ? parsedSteps.length > 0
            ? parsedSteps
            : [1, 5, 10, 25]
          : newType === 'timer'
            ? parsedSteps.length > 0
              ? parsedSteps
              : [30, 60, 120]
            : [1],
      points:
        newType === 'photo_periodic'
          ? 0
          : Math.max(10, Math.round(Number.isFinite(newPoints) ? newPoints : 100)),
      interval_minutes: newType === 'photo_periodic' ? 60 : null,
    };

    onAddChallenge(draft);
    setNewTitle('');
    setNewExerciseId(null);
  };

  const isSportUnified = newCategory === 'sport' && (newType === 'counter' || newType === 'timer');
  const hasQuickAddAdvanced =
    newType === 'counter' || (!isCoopMode && newType !== 'photo_periodic');

  return (
    <div className="rounded-xl border border-hairline bg-surface p-4 space-y-3">
      <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
        Ajouter un défi personnalisé
      </p>

      {isSportUnified ? (
        <ExercisePicker
          unified
          exercises={exercises}
          mostUsed={mostUsedExercises}
          selectedExerciseId={newExerciseId}
          value={newTitle}
          maxLength={120}
          placeholder="Rechercher un exercice (pompes, gainage, planche...)"
          onValueChange={setNewTitle}
          onSelectExercise={handleSelectCatalogExercise}
          onClearExercise={() => setNewExerciseId(null)}
          onUseCustomText={(customTitle) => {
            setNewExerciseId(null);
            setNewTitle(customTitle);
          }}
        />
      ) : (
        <input
          type="text"
          maxLength={120}
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder={
            newType === 'photo_periodic'
              ? 'Titre (ex : 1 photo / heure)'
              : newType === 'boolean'
                ? 'Titre (ex : Finir Minecraft, zéro téléphone...)'
                : 'Titre (ex : Top 1 Fortnite, 10 wins Bedwars...)'
          }
          className="w-full min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
        />
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <select
          value={newType}
          aria-label="Type de défi"
          onChange={(e) => {
            const next = e.target.value as ChallengeType;
            setNewType(next);
            if (next === 'boolean' || next === 'photo_periodic') {
              setNewExerciseId(null);
            }
            if (next === 'timer') {
              setNewTarget(15);
              setNewUnit('min');
            } else if (next === 'photo_periodic') {
              setNewTarget(Math.max(1, Math.round((hours * 60 + minutes) / 60)));
              setNewUnit('photos');
            } else if (next === 'counter') {
              setNewTarget(100);
              setNewUnit('reps');
            }
          }}
          className="col-span-2 sm:col-span-1 min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
        >
          <option value="counter">Compteur (pompes, wins...)</option>
          <option value="timer">Chrono (minutes)</option>
          <option value="boolean">Validation simple (Oui/Non)</option>
          <option value="photo_periodic">Photo périodique (1/h)</option>
        </select>

        <select
          value={newScope}
          aria-label="Portée du défi"
          onChange={(e) => setNewScope(e.target.value as ChallengeScope)}
          className="min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
        >
          <option value="individual">Par personne</option>
          <option value="collective">Collectif</option>
        </select>

        <select
          value={newCategory}
          aria-label="Catégorie du défi"
          onChange={(e) => {
            const next = e.target.value as 'sport' | 'gaming' | 'fun' | 'other';
            setNewCategory(next);
            if (next !== 'sport') {
              setNewExerciseId(null);
            }
          }}
          className="min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink focus:border-copper/60 focus:outline-none"
        >
          <option value="sport">Sport</option>
          <option value="gaming">Gaming</option>
          <option value="fun">Fun / Photo</option>
          <option value="other">Autre</option>
        </select>
      </div>

      {newType !== 'boolean' && (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={1}
            value={newTarget}
            aria-label={
              newType === 'timer'
                ? 'Objectif en minutes'
                : newType === 'photo_periodic'
                  ? 'Nombre de photos'
                  : 'Objectif'
            }
            onChange={(e) => setNewTarget(Number(e.target.value))}
            placeholder={
              newType === 'timer'
                ? 'Minutes'
                : newType === 'photo_periodic'
                  ? 'Nb photos'
                  : 'Objectif'
            }
            className={`min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 font-mono-num text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none ${
              newType !== 'counter' ? 'col-span-2 sm:col-span-1' : ''
            }`}
          />

          {newType === 'counter' && (
            <input
              type="text"
              value={newUnit}
              aria-label="Unité"
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="Unité (pompes, wins...)"
              className="min-w-0 rounded-lg border border-hairline-strong bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
            />
          )}
        </div>
      )}

      {/* Options avancées repliées (quick_steps + points hors coop) */}
      {hasQuickAddAdvanced && (
        <div className="rounded-lg border border-hairline bg-canvas/55">
          <button
            type="button"
            onClick={() => setNewChallengeAdvancedOpen((v) => !v)}
            aria-expanded={newChallengeAdvancedOpen}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="font-semibold">Options avancées</span>
              <span className="truncate font-mono-num text-[10px] text-ink-muted">
                {newType === 'counter' && !isCoopMode
                  ? 'Boutons rapides · points'
                  : newType === 'counter'
                    ? 'Boutons rapides'
                    : 'Points'}
              </span>
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-200 ${
                newChallengeAdvancedOpen ? 'rotate-180 text-copper' : ''
              }`}
            />
          </button>

          {newChallengeAdvancedOpen && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-hairline p-3 sm:grid-cols-2">
              {newType === 'counter' && (
                <div className="min-w-0">
                  <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Boutons rapides
                  </label>
                  <input
                    type="text"
                    value={newQuickSteps}
                    aria-label="Boutons rapides"
                    onChange={(e) => setNewQuickSteps(e.target.value)}
                    placeholder="5, 10, 20, 50"
                    className="mt-1 w-full min-w-0 rounded-lg border border-hairline-strong bg-surface px-3 py-2 font-mono-num text-xs text-ink placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                  />
                </div>
              )}

              {!isCoopMode && (
                <div className="min-w-0">
                  <label className="block font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Points attribués
                  </label>
                  <div className="relative mt-1">
                    <input
                      type="number"
                      min={10}
                      max={10000}
                      step={10}
                      value={newPoints}
                      aria-label="Points attribués"
                      onChange={(e) => setNewPoints(Number(e.target.value))}
                      placeholder="100"
                      className="w-full min-w-0 rounded-lg border border-hairline-strong bg-surface py-2 pl-3 pr-10 font-mono-num text-xs text-copper placeholder:text-ink-muted focus:border-copper/60 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono-num text-[11px] text-ink-muted">
                      pts
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {newType === 'photo_periodic' && (
        <p className="text-[11px] text-ink-muted">
          Les défis photo/heure ne rapportent pas de points et ne bloquent pas la fin de session.
        </p>
      )}

      <button
        type="button"
        onClick={handleAddChallenge}
        disabled={!newTitle.trim()}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-hover disabled:opacity-40 cursor-pointer"
      >
        <Plus className="h-4 w-4 text-sage" />
        Ajouter à la liste
      </button>
    </div>
  );
}
