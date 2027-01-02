import { Suspense, lazy, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BellRing,
  Camera,
  CheckCircle2,
  Flag,
  Lock,
  Plus,
  Search,
  SlidersHorizontal,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import { sortPhotosChronologically } from '../lib/photoTimeline';
import { useSessionController, type SessionTabKey } from '../hooks/useSessionController';
import { ActivityFeedTab } from '../components/ActivityFeedTab';
import { ChallengeCard } from '../components/ChallengeCard';
import { ChallengeFormModal } from '../components/ChallengeFormModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { CelebrationOverlay } from '../components/CelebrationOverlay';
import { InviteModal } from '../components/InviteModal';
import { LastPhotoPromptModal } from '../components/LastPhotoPromptModal';
import { LeaderboardTab } from '../components/LeaderboardTab';
import { PhotoGalleryTab } from '../components/PhotoGalleryTab';
import { PhotoLightboxModal } from '../components/PhotoLightboxModal';
import { SessionHeader, SessionUtilityControls } from '../components/SessionHeader';
import { SessionLobby } from '../components/SessionLobby';
import { SessionSettingsModal } from '../components/SessionSettingsModal';
import { VictoryCelebration } from '../components/VictoryCelebration';

const SessionRecapCharts = lazy(() =>
  import('../components/SessionRecapCharts').then((m) => ({
    default: m.SessionRecapCharts,
  })),
);

export function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const ctrl = useSessionController(id);
  const recapSectionRef = useRef<HTMLDivElement | null>(null);

  if (ctrl.loading) {
    return (
      <div className="rounded-xl border border-hairline bg-surface p-10 text-center text-sm text-ink-secondary">
        Chargement de la session...
      </div>
    );
  }

  if (!ctrl.bundle || !ctrl.profile || !ctrl.standings || !ctrl.derived) {
    return (
      <div className="rounded-xl border border-hairline bg-surface p-10 text-center">
        <p className="text-sm text-ink-secondary">Session introuvable ou accès refusé.</p>
        <button
          type="button"
          onClick={() => ctrl.navigate('/')}
          className="mt-4 rounded-lg bg-ink px-4 py-2 font-display text-xs font-bold text-canvas hover:bg-white cursor-pointer"
        >
          Retour à l’accueil
        </button>
      </div>
    );
  }

  const { bundle, profile, standings, derived, activeLogs, photoLogs, challengeFilters } = ctrl;
  const { session, participants, challenges, logs } = bundle;
  const {
    isHost,
    isWaiting,
    isCompleted,
    canLogProgress,
    elapsed,
    remaining,
    isTimeUp,
    timePct,
    globalPace,
    photoCountdown,
    missingPhotoReminder,
  } = derived;
  const {
    completedCount,
    visibleCategoryChips,
    filteredChallenges,
    activeFilteredChallenges,
    completedFilteredChallenges,
    hasActiveFilters,
    hiddenOnlyBecauseCompleted,
  } = challengeFilters;

  const handleViewVictoryRecap = () => {
    ctrl.handleViewVictoryRecap();
    window.requestAnimationFrame(() => {
      recapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div className="space-y-4">
      <CelebrationOverlay event={ctrl.celebration} onDismiss={ctrl.dismissCelebration} />
      {ctrl.lastPhotoOpportunity && !ctrl.victoryModalOpen && (
        <LastPhotoPromptModal
          key={ctrl.lastPhotoOpportunity.challenge.id}
          open
          opportunity={ctrl.lastPhotoOpportunity}
          onTakeLastPhoto={ctrl.handleTakeLastPhotoAndComplete}
          onCompleteNow={ctrl.handleCompleteNowFromPhotoPrompt}
        />
      )}
      {ctrl.victorySummary && (
        <VictoryCelebration
          open={ctrl.victoryModalOpen}
          bundle={bundle}
          summary={ctrl.victorySummary}
          onViewRecap={handleViewVictoryRecap}
          onClose={ctrl.handleCloseVictoryModal}
        />
      )}

      {/* Hero : Salle d'attente unifiée en statut waiting, sinon Hero Chrono Suisse ouvert */}
      {isWaiting ? (
        <div className="space-y-3">
          <div className="flex items-center justify-end">
            <SessionUtilityControls
              session={session}
              isHost={isHost}
              isWaiting
              isCompleted={false}
              manageMode={ctrl.manageMode}
              alertPrefs={ctrl.alertPrefs}
              onOpenInvite={() => ctrl.setInviteOpen(true)}
              onToggleManageMode={ctrl.handleToggleManageMode}
              onStatusChange={ctrl.handleStatusChange}
              onOpenSettings={() => ctrl.setSettingsOpen(true)}
              onDeleteSession={ctrl.handleDeleteSession}
              onTemplateChange={() => void ctrl.refreshBundle()}
              onNotify={ctrl.showToast}
            />
          </div>
          <SessionLobby
            session={session}
            participants={participants}
            challengesCount={challenges.length}
            currentUserId={profile.id}
            isHost={isHost}
            onRefresh={async () => {
              await ctrl.refreshBundle();
            }}
            onStartSession={() => ctrl.handleStatusChange('start')}
            onNotify={(msg) => ctrl.showToast(msg)}
          />
        </div>
      ) : (
        <SessionHeader
          session={session}
          currentUserId={profile.id}
          isHost={isHost}
          isCompleted={isCompleted}
          isTimeUp={isTimeUp}
          elapsed={elapsed}
          remaining={remaining}
          timePct={timePct}
          overallCompletionPct={standings.overallCompletionPct}
          completedChallengesCount={standings.completedChallengesCount}
          totalChallengeInstances={standings.totalChallengeInstances}
          globalPace={globalPace}
          photoCountdown={photoCountdown}
          manageMode={ctrl.manageMode}
          alertPrefs={ctrl.alertPrefs}
          notifPermission={ctrl.notifPermission}
          presenceMembers={ctrl.presenceMembers}
          pendingOfflineCount={ctrl.pendingOfflineCount}
          nowMs={ctrl.nowMs}
          onUpdateAlertPrefs={ctrl.updateAlertPrefs}
          onToggleNotifications={ctrl.handleToggleNotifications}
          onOpenInvite={() => ctrl.setInviteOpen(true)}
          onToggleManageMode={ctrl.handleToggleManageMode}
          onStatusChange={ctrl.handleStatusChange}
          onOpenSettings={() => ctrl.setSettingsOpen(true)}
          onDeleteSession={ctrl.handleDeleteSession}
          onTemplateChange={() => void ctrl.refreshBundle()}
          onNotify={ctrl.showToast}
        />
      )}

      {/* Alerte fin du compte à rebours global */}
      {isTimeUp && !ctrl.countdownDismissed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-copper/45 bg-copper-soft px-4 py-3.5">
          <div className="flex items-center gap-3 text-sm text-ink">
            <Flag className="h-5 w-5 text-copper shrink-0" />
            <div>
              <p className="font-display font-bold">Temps écoulé (00:00:00)</p>
              <p className="text-xs text-ink-secondary">
                {isHost
                  ? 'Souhaites-tu clôturer la session et générer le bilan final ?'
                  : 'Le chrono est terminé. En attente de la clôture par l’hôte.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isHost && (
              <button
                type="button"
                onClick={() => void ctrl.handleStatusChange('complete')}
                className="h-9 rounded-lg bg-ink px-3.5 font-display text-xs font-bold text-canvas hover:bg-white cursor-pointer"
              >
                Clôturer la session
              </button>
            )}
            <button
              type="button"
              onClick={() => ctrl.setCountdownDismissed(true)}
              className="h-9 rounded-lg border border-copper/35 px-3 text-xs font-semibold text-copper hover:bg-copper/10 cursor-pointer"
            >
              Plus tard
            </button>
          </div>
        </div>
      )}

      {/* Rappel photo horaire */}
      {missingPhotoReminder && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-copper/35 bg-copper-soft px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-ink">
            <BellRing className="h-4 w-4 text-copper shrink-0" />
            <span>
              <strong className="font-semibold text-copper">
                Photo H{missingPhotoReminder.slot}
              </strong>{' '}
              — Pensez à poster la photo de cette heure pour{' '}
              <em className="not-italic font-medium">{missingPhotoReminder.challenge.title}</em>.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              ctrl.focusChallengeByTitle(
                missingPhotoReminder.challenge.title,
                missingPhotoReminder.challenge.id,
              )
            }
            className="h-9 rounded-lg bg-ink px-3.5 font-display text-xs font-bold text-canvas hover:bg-white cursor-pointer shrink-0"
          >
            Prendre la photo
          </button>
        </div>
      )}

      {/* Onglets soulignés */}
      {!isWaiting ? (
        <div
          role="tablist"
          aria-label="Sections de la session"
          className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-hairline"
        >
          {[
            { key: 'challenges' as SessionTabKey, label: 'Défis', icon: CheckCircle2, count: challenges.length },
            { key: 'leaderboard' as SessionTabKey, label: 'Équipe', icon: Trophy, count: participants.length },
            { key: 'feed' as SessionTabKey, label: 'Fil Live', icon: Activity, count: activeLogs.length },
            { key: 'photos' as SessionTabKey, label: 'Photos', icon: Camera, count: photoLogs.length },
            { key: 'recap' as SessionTabKey, label: 'Stats', icon: BarChart3 },
          ].map(({ key, label, icon: Icon, count }) => {
            const active = ctrl.activeTab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => ctrl.setActiveTab(key)}
                className={`relative inline-flex items-center gap-1.5 pb-3 pt-1 px-0.5 font-display text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper/60 focus-visible:rounded-sm ${
                  active ? 'text-ink' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-copper' : 'text-ink-muted'}`} />
                {label}
                {typeof count === 'number' && (
                  <span
                    className={`font-mono-num text-[11px] font-medium ${
                      active ? 'text-ink-secondary' : 'text-ink-muted'
                    }`}
                  >
                    {count}
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-copper"
                  />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-base font-bold text-ink">
              Aperçu des défis ({challenges.length})
            </h2>
            <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-medium text-steel">
              <Lock className="h-3 w-3" />
              Verrouillés avant le départ
            </span>
          </div>
        </div>
      )}

      {/* TAB 1: CHALLENGES */}
      {(isWaiting || ctrl.activeTab === 'challenges') && (
        <div className="space-y-4">
          {/* Barre sticky de recherche & filtres */}
          <div className="sticky top-14 sm:top-16 z-20 py-2.5 bg-canvas/95 backdrop-blur-sm border-b border-hairline space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={ctrl.searchQuery}
                  onChange={(e) => ctrl.setSearchQuery(e.target.value)}
                  disabled={ctrl.manageMode}
                  placeholder="Rechercher un défi..."
                  className="h-10 w-full rounded-lg border border-hairline bg-surface pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none disabled:opacity-50"
                />
                {ctrl.searchQuery && !ctrl.manageMode && (
                  <button
                    type="button"
                    onClick={() => ctrl.setSearchQuery('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!ctrl.manageMode && (
                  <button
                    type="button"
                    onClick={() => ctrl.setFiltersOpen((v) => !v)}
                    aria-expanded={ctrl.filtersOpen}
                    aria-controls="challenges-filters-panel"
                    className={`relative inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      ctrl.filtersOpen || hasActiveFilters
                        ? 'border-copper/50 bg-copper-soft text-copper'
                        : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Filtre</span>
                    {hasActiveFilters && (
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-copper" />
                    )}
                  </button>
                )}

                {isHost && !isCompleted && (
                  <button
                    type="button"
                    onClick={() => {
                      ctrl.setEditingChallenge(null);
                      ctrl.setChallengeModalOpen(true);
                    }}
                    className="inline-flex h-10 items-center gap-1 rounded-lg bg-ink px-3 sm:px-3.5 font-display text-xs font-bold text-canvas hover:bg-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span className="hidden sm:inline">Nouveau défi</span>
                    <span className="sm:hidden">Défi</span>
                  </button>
                )}
              </div>
            </div>

            {!ctrl.manageMode && ctrl.filtersOpen && (
              <div
                id="challenges-filters-panel"
                className="animate-home-enter flex items-center gap-1.5 overflow-x-auto no-scrollbar"
              >
                {visibleCategoryChips.map((cat) => {
                  const active = ctrl.filterCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => ctrl.setFilterCategory(cat.key)}
                      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-ink text-canvas font-semibold'
                          : 'border border-hairline bg-surface text-ink-secondary hover:text-ink'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span
                        className={`font-mono-num text-[10px] ${
                          active ? 'text-canvas/70' : 'text-ink-muted'
                        }`}
                      >
                        {cat.count}
                      </span>
                    </button>
                  );
                })}

                <span className="mx-0.5 h-4 w-px shrink-0 bg-hairline" aria-hidden="true" />

                {(
                  [
                    { key: 'collective', label: 'Collectifs' },
                    { key: 'individual', label: 'Par pers.' },
                  ] as const
                ).map((scopeOpt) => {
                  const active = ctrl.filterScope === scopeOpt.key;
                  return (
                    <button
                      key={scopeOpt.key}
                      type="button"
                      onClick={() => ctrl.setFilterScope(active ? 'all' : scopeOpt.key)}
                      className={`inline-flex h-8 shrink-0 items-center rounded-md px-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'border border-copper/50 bg-copper-soft text-copper font-semibold'
                          : 'border border-hairline bg-surface text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {scopeOpt.label}
                    </button>
                  );
                })}

                {!isWaiting && !isCompleted && (
                  <button
                    type="button"
                    onClick={() => ctrl.setShowCompleted((v) => !v)}
                    aria-pressed={ctrl.showCompleted}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                      ctrl.showCompleted
                        ? 'border border-sage/50 bg-sage-soft text-sage font-semibold'
                        : 'border border-hairline bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Terminés</span>
                    <span className="font-mono-num text-[10px] opacity-80">({completedCount})</span>
                  </button>
                )}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={ctrl.resetFilters}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-hairline-strong bg-surface-elevated px-2.5 text-[11px] font-medium text-ink hover:bg-surface-hover whitespace-nowrap cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    Effacer
                  </button>
                )}
              </div>
            )}
          </div>

          {ctrl.manageMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-steel/35 bg-steel-soft px-3.5 py-2.5 text-xs text-ink">
              <span>
                Mode gestion actif : utilise les flèches pour réorganiser l’ordre, ou modifie /
                supprime un défi.
              </span>
              <button
                type="button"
                onClick={() => ctrl.setManageMode(false)}
                className="rounded-md bg-ink px-3 py-1 font-display text-[11px] font-bold text-canvas hover:bg-white cursor-pointer"
              >
                Terminer
              </button>
            </div>
          )}

          {/* Zone de liste */}
          <div className="space-y-3">
            {hasActiveFilters && !ctrl.manageMode && filteredChallenges.length > 0 && (
              <p className="font-mono-num text-[11px] text-ink-muted">
                {filteredChallenges.length} défi{filteredChallenges.length > 1 ? 's' : ''} affiché
                {filteredChallenges.length > 1 ? 's' : ''} sur {challenges.length}
              </p>
            )}

            {filteredChallenges.length === 0 ? (
              <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/60 p-8 text-center">
                <p className="text-sm text-ink-secondary">
                  {challenges.length === 0
                    ? 'Aucun défi dans cette session pour le moment.'
                    : hiddenOnlyBecauseCompleted
                      ? hasActiveFilters
                        ? 'Tous les défis correspondant aux filtres sont déjà terminés.'
                        : 'Tous les défis sont terminés !'
                      : 'Aucun défi ne correspond aux filtres sélectionnés.'}
                </p>
                {(hiddenOnlyBecauseCompleted || (hasActiveFilters && !ctrl.manageMode)) && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    {hiddenOnlyBecauseCompleted && (
                      <button
                        type="button"
                        onClick={() => ctrl.setShowCompleted(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sage/45 bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage hover:bg-sage/20 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Afficher les défis terminés
                      </button>
                    )}
                    {hasActiveFilters && !ctrl.manageMode && (
                      <button
                        type="button"
                        onClick={ctrl.resetFilters}
                        className="rounded-lg border border-hairline-strong bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink hover:bg-surface-hover cursor-pointer"
                      >
                        Réinitialiser les filtres
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                {activeFilteredChallenges.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {activeFilteredChallenges.map((c, idx) => (
                      <ChallengeCard
                        key={c.id}
                        session={session}
                        challenge={c}
                        participants={participants}
                        logs={logs}
                        currentUserId={profile.id}
                        nowMs={ctrl.nowMs}
                        disabled={!canLogProgress}
                        manageMode={ctrl.manageMode}
                        canMoveUp={idx > 0}
                        canMoveDown={idx < activeFilteredChallenges.length - 1}
                        onEdit={(target) => {
                          ctrl.setEditingChallenge(target);
                          ctrl.setChallengeModalOpen(true);
                        }}
                        onDelete={ctrl.handleDeleteChallenge}
                        onMoveUp={(target) => void ctrl.handleMoveChallenge(target, -1)}
                        onMoveDown={(target) => void ctrl.handleMoveChallenge(target, 1)}
                        onLog={ctrl.handleLog}
                        onUndo={ctrl.handleUndo}
                      />
                    ))}
                  </div>
                )}

                {completedFilteredChallenges.length > 0 && (
                  <div className={activeFilteredChallenges.length > 0 ? 'pt-2 space-y-3' : 'space-y-3'}>
                    <div className="flex items-center gap-2 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-sage">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Terminé{completedFilteredChallenges.length > 1 ? 's' : ''} (
                        {completedFilteredChallenges.length})
                      </span>
                      <span className="h-px flex-1 bg-hairline" aria-hidden="true" />
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {completedFilteredChallenges.map((c) => (
                        <ChallengeCard
                          key={c.id}
                          session={session}
                          challenge={c}
                          participants={participants}
                          logs={logs}
                          currentUserId={profile.id}
                          nowMs={ctrl.nowMs}
                          disabled={!canLogProgress}
                          manageMode={false}
                          onEdit={(target) => {
                            ctrl.setEditingChallenge(target);
                            ctrl.setChallengeModalOpen(true);
                          }}
                          onDelete={ctrl.handleDeleteChallenge}
                          onLog={ctrl.handleLog}
                          onUndo={ctrl.handleUndo}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LEADERBOARD / SQUAD */}
      {!isWaiting && ctrl.activeTab === 'leaderboard' && (
        <LeaderboardTab
          session={session}
          participants={standings.participants}
          teams={standings.teams}
          currentUserId={profile.id}
          addedFriendIds={ctrl.addedFriendIds}
          onAddFriend={ctrl.handleAddFriendFromSession}
        />
      )}

      {/* TAB 3: LIVE ACTIVITY FEED */}
      {!isWaiting && ctrl.activeTab === 'feed' && (
        <ActivityFeedTab
          logs={activeLogs}
          reactions={bundle.reactions || []}
          challenges={challenges}
          participants={participants}
          currentUserId={profile.id}
          isHost={isHost}
          canLogProgress={canLogProgress}
          onUndo={ctrl.handleUndo}
          onToggleReaction={ctrl.handleToggleReaction}
          onOpenPhoto={(log) => ctrl.setLightboxLog(log)}
        />
      )}

      {/* TAB 4: PHOTO GALLERY */}
      {!isWaiting && ctrl.activeTab === 'photos' && (
        <PhotoGalleryTab
          session={session}
          challenges={challenges}
          participants={participants}
          photoLogs={photoLogs}
          nowMs={ctrl.nowMs}
          canLogProgress={canLogProgress}
          onOpenLightbox={(log, autoplay = false) => {
            ctrl.setLightboxAutoplay(autoplay);
            ctrl.setLightboxLog(log);
          }}
          onGoToPhotoChallenge={(challengeTitle) => ctrl.focusChallengeByTitle(challengeTitle)}
        />
      )}

      {/* TAB 5: RECAP & CHARTS */}
      {!isWaiting && ctrl.activeTab === 'recap' && (
        <div ref={recapSectionRef} className="scroll-mt-20">
          <Suspense
            fallback={
              <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-xs text-ink-secondary">
                Chargement des graphiques du bilan…
              </div>
            }
          >
            <SessionRecapCharts bundle={bundle} />
          </Suspense>
        </div>
      )}

      {/* Floating Undo Toast */}
      {ctrl.toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 z-40 -translate-x-1/2 flex items-center gap-3 rounded-xl border border-hairline-strong bg-surface-elevated px-4 py-3 shadow-2xl max-w-[calc(100vw-2rem)]">
          <span className="text-xs font-medium text-ink">{ctrl.toast.text}</span>
          {ctrl.toast.log && (
            <button
              type="button"
              onClick={() => void ctrl.handleUndo(ctrl.toast!.log!)}
              className="inline-flex items-center gap-1 rounded-md bg-copper-soft border border-copper/35 px-2.5 py-1 text-xs font-semibold text-copper hover:bg-copper/20 cursor-pointer shrink-0"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Annuler
            </button>
          )}
        </div>
      )}

      {/* Modales */}
      <PhotoLightboxModal
        photos={sortPhotosChronologically(photoLogs)}
        currentPhotoId={ctrl.lightboxLog?.id ?? null}
        autoplay={ctrl.lightboxAutoplay}
        participants={participants}
        currentUserId={profile.id}
        isHost={isHost}
        canDelete={canLogProgress}
        onSelectPhoto={(log) => ctrl.setLightboxLog(log)}
        onClose={() => {
          ctrl.setLightboxAutoplay(false);
          ctrl.setLightboxLog(null);
        }}
        onDeletePhoto={ctrl.handleUndo}
      />

      {ctrl.challengeModalOpen && (
        <ChallengeFormModal
          key={ctrl.editingChallenge?.id ?? 'new'}
          open={ctrl.challengeModalOpen}
          mode={session.mode}
          sessionDurationSeconds={session.duration_seconds}
          initialChallenge={ctrl.editingChallenge}
          existingLogsCount={
            ctrl.editingChallenge
              ? activeLogs.filter((l) => l.challenge_id === ctrl.editingChallenge!.id).length
              : 0
          }
          onClose={() => {
            ctrl.setChallengeModalOpen(false);
            ctrl.setEditingChallenge(null);
          }}
          onSubmit={ctrl.handleSaveChallengeModal}
        />
      )}

      <InviteModal
        open={ctrl.inviteOpen}
        onClose={() => ctrl.setInviteOpen(false)}
        sessionTitle={session.title}
        inviteCode={session.invite_code}
      />

      {ctrl.settingsOpen && (
        <SessionSettingsModal
          key={`${session.id}-${session.duration_seconds}-${session.title}`}
          open={ctrl.settingsOpen}
          session={session}
          onClose={() => ctrl.setSettingsOpen(false)}
          onSave={ctrl.handleSaveSettings}
        />
      )}

      <ConfirmModal
        open={Boolean(ctrl.confirmDialog)}
        title={ctrl.confirmDialog?.title ?? ''}
        description={ctrl.confirmDialog?.description ?? ''}
        confirmLabel={ctrl.confirmDialog?.confirmLabel ?? 'Confirmer'}
        variant={ctrl.confirmDialog?.variant ?? 'primary'}
        loading={ctrl.confirmLoading}
        onCancel={() => {
          if (!ctrl.confirmLoading) ctrl.setConfirmDialog(null);
        }}
        onConfirm={ctrl.handleConfirmDialog}
      />
    </div>
  );
}
