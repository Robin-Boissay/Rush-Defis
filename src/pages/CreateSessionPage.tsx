import { ArrowLeft, ArrowRight, Check, Loader2, RotateCcw, Zap } from 'lucide-react';
import { useCreateSessionWizard } from '../hooks/useCreateSessionWizard';
import { ChallengeFormModal } from '../components/ChallengeFormModal';
import { ChallengeLibraryModal } from '../components/ChallengeLibraryModal';
import { CreateSessionStepChallenges } from '../components/create-session/CreateSessionStepChallenges';
import { CreateSessionStepFormat } from '../components/create-session/CreateSessionStepFormat';
import { CreateSessionStepLaunch } from '../components/create-session/CreateSessionStepLaunch';
import { WIZARD_STEPS, type WizardStep } from '../components/create-session/wizardTypes';

export function CreateSessionPage() {
  const wizard = useCreateSessionWizard();
  const {
    profile,
    navigate,
    step,
    title,
    description,
    setDescription,
    mode,
    rankingRule,
    isTimeRace,
    hours,
    minutes,
    challenges,
    saveAsTemplate,
    setSaveAsTemplate,
    quickStartOpen,
    setQuickStartOpen,
    expressLaunchingId,
    libraryOpen,
    setLibraryOpen,
    editingIndex,
    setEditingIndex,
    customTemplates,
    templatesLoading,
    removingTemplateId,
    activeSourceLabel,
    prefillError,
    friends,
    selectedFriendIds,
    teamAssignments,
    exercises,
    mostUsedExercises,
    suggestedDurations,
    durationSeconds,
    workloadSummary,
    teamOptions,
    isCoopMode,
    isStep1Complete,
    isStep2Complete,
    isReadyToLaunch,
    isBusy,
    submitting,
    error,
    goToStep,
    handleModeChange,
    handleRankingRuleChange,
    handleTitleChange,
    handleHoursChange,
    handleMinutesChange,
    handleSelectDurationChip,
    applyPreset,
    applyCustomTemplate,
    handleExpressLaunchPreset,
    handleExpressLaunchTemplate,
    handleRemoveTemplate,
    toggleFriend,
    handleTeamChange,
    addChallenge,
    updateChallengeAt,
    removeChallenge,
    moveChallenge,
    handleNextStep,
    submitSession,
    handleFormSubmit,
  } = wizard;

  if (!profile) return null;

  return (
    <>
      <form onSubmit={handleFormSubmit} className="min-w-0 max-w-full space-y-5 pb-10">
        {/* En-tête */}
        <header className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Retour"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline-strong bg-surface text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
                Créer une session
              </h1>
              <p className="font-mono-num text-[11px] text-ink-muted">
                Étape {step} / 3 · {WIZARD_STEPS[step - 1].fullLabel}
              </p>
            </div>
          </div>

          {isReadyToLaunch && step < 3 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void submitSession()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sage px-3 py-2 font-display text-xs font-bold text-canvas transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5 fill-current" />
              )}
              <span className="hidden sm:inline">Lancer directement</span>
              <span className="sm:hidden">Lancer</span>
            </button>
          )}
        </header>

        {/* Barre de progression cliquable (3 étapes) */}
        <nav aria-label="Étapes de création" className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            {WIZARD_STEPS.map((item) => {
              const isActive = step === item.id;
              const isDone =
                (item.id === 1 && isStep1Complete && step > 1) ||
                (item.id === 2 && isStep2Complete && step > 2);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToStep(item.id)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'border-sage/55 bg-sage-soft text-ink'
                      : isDone
                        ? 'border-sage/30 bg-surface text-sage hover:border-sage/50'
                        : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                  }`}
                >
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono-num text-[10px] font-bold ${
                      isActive
                        ? 'bg-sage text-canvas'
                        : isDone
                          ? 'bg-sage-soft text-sage'
                          : 'bg-surface-elevated text-ink-muted'
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3 stroke-[2.75]" /> : item.id}
                  </span>
                  <span className="truncate sm:hidden">{item.shortLabel}</span>
                  <span className="hidden truncate sm:inline">{item.fullLabel}</span>
                  {item.id === 2 && challenges.length > 0 && (
                    <span className="shrink-0 rounded-full bg-surface-elevated px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-ink">
                      {challenges.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-surface-elevated">
            <div
              className="h-full rounded-full bg-sage transition-all duration-300"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </nav>

        {/* Bandeau pré-remplissage (?from= ou preset chargé) */}
        {activeSourceLabel && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-sage/35 bg-sage-soft px-3.5 py-2.5 text-xs text-ink">
            <div className="flex min-w-0 items-center gap-2">
              <RotateCcw className="h-4 w-4 shrink-0 text-sage" />
              <span className="min-w-0 break-words">
                Pré-rempli depuis{' '}
                <strong className="font-semibold text-sage">« {activeSourceLabel} »</strong> —
                ajuste librement ou passe directement au lancement.
              </span>
            </div>
            {isReadyToLaunch && (
              <div className="flex shrink-0 items-center gap-1.5">
                {step !== 3 && (
                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="rounded-md border border-sage/40 bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink hover:bg-surface-elevated cursor-pointer"
                  >
                    Étape 3
                  </button>
                )}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void submitSession()}
                  className="inline-flex items-center gap-1 rounded-md bg-sage px-2.5 py-1 font-display text-[11px] font-bold text-canvas hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  <Zap className="h-3 w-3 fill-current" />
                  Lancer directement
                </button>
              </div>
            )}
          </div>
        )}

        {prefillError && (
          <div className="rounded-xl border border-copper/45 bg-copper-soft px-4 py-3 text-xs text-ink">
            {prefillError}
          </div>
        )}

        {/* ==================== ÉTAPE 1 — FORMAT & DURÉE ==================== */}
        {step === 1 && (
          <CreateSessionStepFormat
            quickStart={{
              open: quickStartOpen,
              onToggleOpen: () => setQuickStartOpen((prev) => !prev),
              customTemplates,
              templatesLoading,
              removingTemplateId,
              expressLaunchingId,
              isBusy,
              onApplyPreset: applyPreset,
              onApplyTemplate: applyCustomTemplate,
              onExpressLaunchPreset: handleExpressLaunchPreset,
              onExpressLaunchTemplate: handleExpressLaunchTemplate,
              onRemoveTemplate: handleRemoveTemplate,
            }}
            title={title}
            description={description}
            mode={mode}
            rankingRule={rankingRule}
            hours={hours}
            minutes={minutes}
            suggestedDurations={suggestedDurations}
            onTitleChange={handleTitleChange}
            onDescriptionChange={setDescription}
            onModeChange={handleModeChange}
            onRankingRuleChange={handleRankingRuleChange}
            onHoursChange={handleHoursChange}
            onMinutesChange={handleMinutesChange}
            onSelectDurationChip={handleSelectDurationChip}
          />
        )}

        {/* ==================== ÉTAPE 2 — DÉFIS ==================== */}
        {step === 2 && (
          <CreateSessionStepChallenges
            challenges={challenges}
            workloadSummary={workloadSummary}
            isCoopMode={isCoopMode}
            isTimeRace={isTimeRace}
            durationSeconds={durationSeconds}
            hours={hours}
            minutes={minutes}
            exercises={exercises}
            mostUsedExercises={mostUsedExercises}
            onOpenLibrary={() => setLibraryOpen(true)}
            onMoveChallenge={moveChallenge}
            onEditChallenge={setEditingIndex}
            onRemoveChallenge={removeChallenge}
            onAddChallenge={addChallenge}
          />
        )}

        {/* ==================== ÉTAPE 3 — AMIS & LANCEMENT ==================== */}
        {step === 3 && (
          <CreateSessionStepLaunch
            profile={profile}
            title={title}
            mode={mode}
            isTimeRace={isTimeRace}
            durationSeconds={durationSeconds}
            challengesCount={challenges.length}
            workloadSummary={workloadSummary}
            isCoopMode={isCoopMode}
            isStep1Complete={isStep1Complete}
            isStep2Complete={isStep2Complete}
            friends={friends}
            selectedFriendIds={selectedFriendIds}
            teamAssignments={teamAssignments}
            teamOptions={teamOptions}
            saveAsTemplate={saveAsTemplate}
            onGoToStep={goToStep}
            onToggleFriend={toggleFriend}
            onTeamChange={handleTeamChange}
            onSaveAsTemplateChange={setSaveAsTemplate}
          />
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-coral/35 bg-coral-soft px-4 py-3 text-sm text-coral"
          >
            {error}
          </div>
        )}

        {/* Navigation claire en bas du wizard */}
        <div className="flex items-center justify-between gap-3 border-t border-hairline pt-4">
          {step === 1 ? (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-11 rounded-lg border border-hairline-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
            >
              Annuler
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as WizardStep)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Précédent
            </button>
          )}

          {step < 3 ? (
            <button
              key="wizard-next-step"
              type="button"
              onClick={(e) => {
                e.preventDefault();
                handleNextStep();
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-ink px-5 py-2.5 font-display text-sm font-bold text-canvas transition-opacity hover:opacity-90 active:scale-[0.99] cursor-pointer"
            >
              <span>{step === 1 ? 'Suivant · Défis' : 'Suivant · Amis'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              key="wizard-submit-session"
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-ink px-6 py-2.5 font-display text-sm font-bold text-canvas transition-opacity hover:opacity-90 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Création...' : 'Créer la session'}
            </button>
          )}
        </div>
      </form>

      <ChallengeLibraryModal
        open={libraryOpen}
        durationSeconds={Math.max(60, durationSeconds)}
        existingTitles={challenges.map((c) => c.title)}
        onAdd={addChallenge}
        onClose={() => setLibraryOpen(false)}
      />

      {editingIndex !== null && challenges[editingIndex] && (
        <ChallengeFormModal
          key={`edit-draft-${editingIndex}`}
          open={editingIndex !== null}
          mode={mode}
          sessionMode={mode}
          isTimeRace={isTimeRace}
          sessionDurationSeconds={Math.max(60, durationSeconds)}
          initialChallenge={challenges[editingIndex]}
          exercises={exercises}
          mostUsedExercises={mostUsedExercises}
          onClose={() => setEditingIndex(null)}
          onSubmit={async (updatedDraft) => {
            updateChallengeAt(editingIndex, updatedDraft);
          }}
        />
      )}
    </>
  );
}
