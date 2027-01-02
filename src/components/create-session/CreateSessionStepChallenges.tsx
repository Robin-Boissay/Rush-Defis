import { ArrowDown, ArrowUp, BookOpen, Pencil, Trash2, TrendingUp } from 'lucide-react';
import type { BuilderWorkloadSummary } from '../../lib/challengeLibrary';
import type { ExerciseUsageStat } from '../../lib/exercises';
import type { CreateChallengeDraft, ExerciseDefinition } from '../../types';
import { CreateSessionQuickAddForm } from './CreateSessionQuickAddForm';
import { TYPE_META } from './wizardTypes';

export interface CreateSessionStepChallengesProps {
  challenges: CreateChallengeDraft[];
  workloadSummary: BuilderWorkloadSummary;
  isCoopMode: boolean;
  isTimeRace?: boolean;
  durationSeconds?: number;
  hours: number;
  minutes: number;
  exercises: ExerciseDefinition[];
  mostUsedExercises: ExerciseUsageStat[];
  onOpenLibrary: () => void;
  onMoveChallenge: (index: number, direction: -1 | 1) => void;
  onEditChallenge: (index: number) => void;
  onRemoveChallenge: (index: number) => void;
  onAddChallenge: (draft: CreateChallengeDraft) => void;
}

export function CreateSessionStepChallenges({
  challenges,
  workloadSummary,
  isCoopMode,
  isTimeRace = false,
  durationSeconds = 3600,
  hours,
  minutes,
  exercises,
  mostUsedExercises,
  onOpenLibrary,
  onMoveChallenge,
  onEditChallenge,
  onRemoveChallenge,
  onAddChallenge,
}: CreateSessionStepChallengesProps) {
  const hidePoints = isCoopMode || isTimeRace;
  const isUnlimitedRace = isTimeRace && durationSeconds <= 0;
  const totalRepsPerPlayer = Math.round(
    challenges
      .filter((c) => c.type === 'counter')
      .reduce((acc, c) => acc + Math.max(0, c.target_value), 0),
  );

  return (
    <section className="space-y-4 animate-home-morph">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold tracking-tight text-ink">
            Liste des défis ({challenges.length})
          </h2>
          <p className="text-xs text-ink-secondary">
            {isTimeRace
              ? 'Chaque participant réalise toute la liste : le plus rapide gagne le chrono.'
              : 'Réorganise, ajuste les objectifs ou pioche dans la bibliothèque.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLibrary}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
        >
          <BookOpen className="h-3.5 w-3.5 text-sage" />
          Bibliothèque d’idées
        </button>
      </div>

      {/* Aperçu de la charge estimée */}
      {challenges.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-hairline bg-surface px-3.5 py-2.5 text-[11px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <TrendingUp className="h-3.5 w-3.5 text-sage" />
            {isUnlimitedRace ? 'Parcours par joueur :' : 'Charge estimée :'}
          </span>
          {isUnlimitedRace ? (
            totalRepsPerPlayer > 0 && (
              <span>
                <strong className="font-mono-num text-sage">{totalRepsPerPlayer}</strong> reps
              </span>
            )
          ) : (
            workloadSummary.repsPerHourPerPerson > 0 && (
              <span>
                ~
                <strong className="font-mono-num text-sage">
                  {workloadSummary.repsPerHourPerPerson}
                </strong>{' '}
                reps/h par pers.
              </span>
            )
          )}
          {workloadSummary.timerMinutesPerPerson > 0 && (
            <span>
              <strong className="font-mono-num text-steel">
                {workloadSummary.timerMinutesPerPerson} min
              </strong>{' '}
              chrono/pers.
            </span>
          )}
          {workloadSummary.totalPhotos > 0 && (
            <span>
              <strong className="font-mono-num text-copper">{workloadSummary.totalPhotos}</strong>{' '}
              photos
            </span>
          )}
          {!hidePoints && workloadSummary.totalPoints > 0 && (
            <span className="ml-auto font-mono-num font-semibold text-copper">
              {workloadSummary.totalPoints} pts en jeu
            </span>
          )}
        </div>
      )}

      {/* Liste des défis ajoutés */}
      {challenges.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/50 px-4 py-5 text-center space-y-2">
          <p className="text-xs text-ink-secondary">
            Aucun défi dans cette session pour l’instant.
          </p>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sage/40 bg-sage-soft px-3 py-1.5 text-xs font-semibold text-sage hover:bg-sage/20 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Ouvrir la bibliothèque d’idées
          </button>
        </div>
      ) : (
        <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-3">
          {challenges.map((c, idx) => {
            const Icon = TYPE_META[c.type].icon;
            return (
              <div
                key={`${c.title}-${idx}`}
                className="flex min-w-0 items-center justify-between gap-2 py-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface-elevated text-ink-secondary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-bold text-ink">{c.title}</p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-secondary">
                      <span className={c.scope === 'collective' && !isTimeRace ? 'text-steel' : 'text-sage'}>
                        {isTimeRace
                          ? 'Par personne'
                          : c.scope === 'collective'
                            ? 'Collectif'
                            : 'Par personne'}
                      </span>
                      <span className="text-ink-muted">•</span>
                      <span className="font-mono-num">
                        {c.type === 'boolean'
                          ? 'Validation simple'
                          : c.type === 'timer'
                            ? `${Math.round(c.target_value / 60)} min`
                            : `${c.target_value} ${c.unit}`.trim()}
                      </span>
                      {!hidePoints && c.type !== 'photo_periodic' && (
                        <>
                          <span className="text-ink-muted">•</span>
                          <span className="font-mono-num text-copper">{c.points} pts</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveChallenge(idx, -1)}
                    className="rounded-md p-1.5 text-ink-muted hover:bg-surface-elevated hover:text-ink disabled:opacity-25 cursor-pointer"
                    title="Monter"
                    aria-label={`Monter ${c.title}`}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === challenges.length - 1}
                    onClick={() => onMoveChallenge(idx, 1)}
                    className="rounded-md p-1.5 text-ink-muted hover:bg-surface-elevated hover:text-ink disabled:opacity-25 cursor-pointer"
                    title="Descendre"
                    aria-label={`Descendre ${c.title}`}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditChallenge(idx)}
                    className="rounded-md p-1.5 text-ink-secondary hover:bg-surface-elevated hover:text-ink cursor-pointer"
                    title="Modifier ce défi"
                    aria-label={`Modifier ${c.title}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveChallenge(idx)}
                    className="rounded-md p-1.5 text-ink-muted hover:bg-coral-soft hover:text-coral cursor-pointer"
                    title="Supprimer ce défi"
                    aria-label={`Supprimer ${c.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Formulaire rapide d'ajout d'un défi */}
      <CreateSessionQuickAddForm
        hours={hours}
        minutes={minutes}
        isCoopMode={isCoopMode}
        isTimeRace={isTimeRace}
        exercises={exercises}
        mostUsedExercises={mostUsedExercises}
        onAddChallenge={onAddChallenge}
      />
    </section>
  );
}
