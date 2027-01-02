import { useState } from 'react';
import { Plus } from 'lucide-react';
import { resolveCanonicalExercise, type ExerciseUsageStat } from '../../lib/exercises';
import type {
  ChallengeScope,
  ChallengeType,
  CreateChallengeDraft,
  ExerciseDefinition,
} from '../../types';
import { ExercisePicker } from '../ExercisePicker';
import {
  ChallengeFormatFields,
  type ChallengeCategory,
} from '../challengeForm/ChallengeFormatFields';

export interface CreateSessionQuickAddFormProps {
  hours: number;
  minutes: number;
  isCoopMode: boolean;
  isTimeRace?: boolean;
  exercises: ExerciseDefinition[];
  mostUsedExercises: ExerciseUsageStat[];
  onAddChallenge: (draft: CreateChallengeDraft) => void;
}

export function CreateSessionQuickAddForm({
  hours,
  minutes,
  isCoopMode,
  isTimeRace = false,
  exercises,
  mostUsedExercises,
  onAddChallenge,
}: CreateSessionQuickAddFormProps) {
  const [newExerciseId, setNewExerciseId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<ChallengeCategory>('sport');
  const [newScope, setNewScope] = useState<ChallengeScope>('individual');
  const [newType, setNewType] = useState<ChallengeType>('counter');
  const [newTargetInput, setNewTargetInput] = useState('100');
  const [newUnit, setNewUnit] = useState('pompes');
  const [newQuickSteps, setNewQuickSteps] = useState('5, 10, 20, 50');
  const [newPointsInput, setNewPointsInput] = useState('100');
  const [formatExpanded, setFormatExpanded] = useState(false);
  const [newChallengeAdvancedOpen, setNewChallengeAdvancedOpen] = useState(false);

  const defaultHours = Math.max(1, Math.round((hours * 60 + minutes) / 60));

  const handleSelectCatalogExercise = (exercise: ExerciseDefinition) => {
    setNewExerciseId(exercise.id);
    setNewTitle(exercise.name);
    setNewCategory('sport');
    setNewType(exercise.default_type);
    setNewUnit(exercise.default_unit);
    setNewQuickSteps(exercise.default_quick_steps.join(', '));
    setFormatExpanded(false);
    if (exercise.default_type === 'timer') {
      if (newType !== 'timer') setNewTargetInput('15');
    } else if (newType !== 'counter') {
      setNewTargetInput('100');
    }
  };

  const handleTypeChange = (next: ChallengeType) => {
    if (next === newType) return;
    setNewType(next);
    if (next === 'boolean' || next === 'photo_periodic') setNewExerciseId(null);
    if (next === 'timer') {
      setNewTargetInput('15');
      setNewUnit('min');
    } else if (next === 'photo_periodic') {
      setNewTargetInput(String(defaultHours));
      setNewUnit('photos');
      setNewScope('collective');
    } else if (next === 'counter') {
      setNewTargetInput('100');
      setNewUnit((curr) => (curr && curr !== 'min' && curr !== 'photos' ? curr : 'reps'));
    } else {
      setNewTargetInput('1');
      setNewUnit('');
    }
  };

  const handleCategoryChange = (next: ChallengeCategory) => {
    setNewCategory(next);
    if (next !== 'sport') setNewExerciseId(null);
  };

  const handleAddChallenge = () => {
    if (!newTitle.trim()) return;
    const parsedSteps = newQuickSteps
      .split(/[,;\s]+/)
      .map((s) => Number(s.trim().replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n > 0);

    const parsedTarget = Number(newTargetInput.trim().replace(',', '.'));
    const safeTarget =
      Number.isFinite(parsedTarget) && parsedTarget > 0
        ? Math.round(parsedTarget * 10) / 10
        : newType === 'timer'
          ? 15
          : newType === 'photo_periodic'
            ? defaultHours
            : 100;

    const parsedPoints = Number(newPointsInput.trim());
    const safePoints =
      Number.isFinite(parsedPoints) && parsedPoints >= 10 ? Math.round(parsedPoints) : 100;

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
            ? Math.round(Math.max(1, safeTarget) * 60) // saisie en minutes -> stocké en secondes
            : newType === 'photo_periodic'
              ? Math.max(1, Math.round(safeTarget))
              : Math.max(0.1, safeTarget),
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
      points: newType === 'photo_periodic' ? 0 : Math.min(10000, safePoints),
      interval_minutes: newType === 'photo_periodic' ? 60 : null,
    };

    onAddChallenge(draft);
    setNewTitle('');
    setNewExerciseId(null);
    setFormatExpanded(false);
  };

  const isSportUnified = newCategory === 'sport' && (newType === 'counter' || newType === 'timer');
  const canCollapseFormat = newExerciseId !== null && isSportUnified;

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

      <ChallengeFormatFields
        idPrefix="quick-add"
        compact
        canCollapse={canCollapseFormat}
        formatExpanded={formatExpanded}
        onToggleFormatExpanded={() => setFormatExpanded((v) => !v)}
        type={newType}
        category={newCategory}
        unit={newUnit}
        targetInput={newTargetInput}
        scope={newScope}
        isCoopMode={isCoopMode}
        isTimeRace={isTimeRace}
        advancedOpen={newChallengeAdvancedOpen}
        onToggleAdvancedOpen={() => setNewChallengeAdvancedOpen((v) => !v)}
        quickSteps={newQuickSteps}
        pointsInput={newPointsInput}
        onTypeChange={handleTypeChange}
        onCategoryChange={handleCategoryChange}
        onUnitChange={setNewUnit}
        onTargetChange={setNewTargetInput}
        onScopeChange={setNewScope}
        onQuickStepsChange={setNewQuickSteps}
        onPointsChange={setNewPointsInput}
      />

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
