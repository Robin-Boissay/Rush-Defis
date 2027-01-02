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
  Trophy,
} from 'lucide-react';
import { sortPhotosChronologically } from '../lib/photoTimeline';
import { useSessionController, type SessionTabKey } from '../hooks/useSessionController';
import { ActivityFeedTab } from '../components/ActivityFeedTab';
import { CelebrationOverlay } from '../components/CelebrationOverlay';
import { ConfirmModal } from '../components/ConfirmModal';
import { LastPhotoPromptModal } from '../components/LastPhotoPromptModal';
import { LeaderboardTab } from '../components/LeaderboardTab';
import { PhotoGalleryTab } from '../components/PhotoGalleryTab';
import { SessionChallengesTab } from '../components/SessionChallengesTab';
import { SessionHeader, SessionUtilityControls } from '../components/SessionHeader';
import { SessionLobby } from '../components/SessionLobby';
import { SessionToast } from '../components/SessionToast';

const ChallengeFormModal = lazy(() =>
  import('../components/ChallengeFormModal').then((m) => ({ default: m.ChallengeFormModal })),
);
const InviteModal = lazy(() =>
  import('../components/InviteModal').then((m) => ({ default: m.InviteModal })),
);
const PhotoLightboxModal = lazy(() =>
  import('../components/PhotoLightboxModal').then((m) => ({ default: m.PhotoLightboxModal })),
);
const SessionRecapTab = lazy(() =>
  import('../components/SessionRecapTab').then((m) => ({ default: m.SessionRecapTab })),
);
const SessionSettingsModal = lazy(() =>
  import('../components/SessionSettingsModal').then((m) => ({ default: m.SessionSettingsModal })),
);
const VictoryCelebration = lazy(() =>
  import('../components/VictoryCelebration').then((m) => ({ default: m.VictoryCelebration })),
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
  const { session, participants, challenges } = bundle;
  const {
    isHost,
    isWaiting,
    isCompleted,
    isTimeRace,
    canLogProgress,
    elapsed,
    remaining,
    isTimeUp,
    timePct,
    globalPace,
    myRaceStanding,
    myRaceRank,
    finishersCount,
    photoCountdown,
    missingPhotoReminder,
  } = derived;

  const handleViewVictoryRecap = () => {
    ctrl.handleViewVictoryRecap();
    window.requestAnimationFrame(() => {
      recapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const tabs: Array<{
    key: SessionTabKey;
    label: string;
    icon: typeof CheckCircle2;
    count?: number;
  }> = [
    { key: 'challenges', label: 'Défis', icon: CheckCircle2, count: challenges.length },
    {
      key: 'leaderboard',
      label: session.mode === 'coop' ? 'Équipe' : 'Classement',
      icon: Trophy,
      count: participants.length,
    },
    { key: 'feed', label: 'Fil Live', icon: Activity, count: activeLogs.length },
    { key: 'photos', label: 'Photos', icon: Camera, count: photoLogs.length },
    { key: 'recap', label: 'Stats', icon: BarChart3 },
  ];

  const sharedUtilityProps = {
    session,
    isHost,
    manageMode: ctrl.manageMode,
    alertPrefs: ctrl.alertPrefs,
    onOpenInvite: () => ctrl.setInviteOpen(true),
    onToggleManageMode: ctrl.handleToggleManageMode,
    onStatusChange: ctrl.handleStatusChange,
    onOpenSettings: () => ctrl.setSettingsOpen(true),
    onDeleteSession: ctrl.handleDeleteSession,
    onTemplateChange: () => void ctrl.refreshBundle(),
    onNotify: ctrl.showToast,
  };

  const challengeFilterControls = {
    searchQuery: ctrl.searchQuery,
    onSearchQueryChange: ctrl.setSearchQuery,
    filtersOpen: ctrl.filtersOpen,
    onToggleFiltersOpen: () => ctrl.setFiltersOpen((v) => !v),
    filterCategory: ctrl.filterCategory,
    onFilterCategoryChange: ctrl.setFilterCategory,
    filterScope: ctrl.filterScope,
    onFilterScopeChange: ctrl.setFilterScope,
    showCompleted: ctrl.showCompleted,
    onToggleShowCompleted: () => ctrl.setShowCompleted((v) => !v),
    onShowCompleted: () => ctrl.setShowCompleted(true),
    onResetFilters: ctrl.resetFilters,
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
      {ctrl.victorySummary && ctrl.victoryModalOpen && (
        <Suspense fallback={null}>
          <VictoryCelebration
            open={ctrl.victoryModalOpen}
            bundle={bundle}
            summary={ctrl.victorySummary}
            onViewRecap={handleViewVictoryRecap}
            onClose={ctrl.handleCloseVictoryModal}
          />
        </Suspense>
      )}

      {isWaiting ? (
        <div className="space-y-3">
          <div className="flex items-center justify-end">
            <SessionUtilityControls {...sharedUtilityProps} isWaiting isCompleted={false} />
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
          {...sharedUtilityProps}
          currentUserId={profile.id}
          isCompleted={isCompleted}
          isTimeUp={isTimeUp}
          elapsed={elapsed}
          remaining={remaining}
          timePct={timePct}
          overallCompletionPct={standings.overallCompletionPct}
          completedChallengesCount={standings.completedChallengesCount}
          totalChallengeInstances={standings.totalChallengeInstances}
          globalPace={globalPace}
          myRaceStanding={myRaceStanding}
          myRaceRank={myRaceRank}
          finishersCount={finishersCount}
          participantsCount={participants.length}
          photoCountdown={photoCountdown}
          notifPermission={ctrl.notifPermission}
          presenceMembers={ctrl.presenceMembers}
          pendingOfflineCount={ctrl.pendingOfflineCount}
          nowMs={ctrl.nowMs}
          onUpdateAlertPrefs={ctrl.updateAlertPrefs}
          onToggleNotifications={ctrl.handleToggleNotifications}
        />
      )}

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

      {!isWaiting ? (
        <div
          role="tablist"
          aria-label="Sections de la session"
          className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-hairline"
        >
          {tabs.map(({ key, label, icon: Icon, count }) => {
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

      {(isWaiting || ctrl.activeTab === 'challenges') && (
        <SessionChallengesTab
          bundle={bundle}
          currentUserId={profile.id}
          nowMs={ctrl.nowMs}
          isHost={isHost}
          isWaiting={isWaiting}
          isCompleted={isCompleted}
          canLogProgress={canLogProgress}
          manageMode={ctrl.manageMode}
          onExitManageMode={() => ctrl.setManageMode(false)}
          filterControls={challengeFilterControls}
          challengeFilters={challengeFilters}
          onCreateChallenge={() => {
            ctrl.setEditingChallenge(null);
            ctrl.setChallengeModalOpen(true);
          }}
          onEditChallenge={(target) => {
            ctrl.setEditingChallenge(target);
            ctrl.setChallengeModalOpen(true);
          }}
          onDeleteChallenge={ctrl.handleDeleteChallenge}
          onMoveChallenge={(target, dir) => void ctrl.handleMoveChallenge(target, dir)}
          onLog={ctrl.handleLog}
          onUndo={ctrl.handleUndo}
        />
      )}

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

      {!isWaiting && ctrl.activeTab === 'recap' && (
        <Suspense
          fallback={
            <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-sm text-ink-secondary">
              Chargement du bilan...
            </div>
          }
        >
          <SessionRecapTab bundle={bundle} standings={standings} sectionRef={recapSectionRef} />
        </Suspense>
      )}

      <SessionToast
        toast={ctrl.toast}
        onUndo={(log) => void ctrl.handleUndo(log)}
        onDismiss={ctrl.dismissToast}
      />

      {ctrl.lightboxLog && (
        <Suspense fallback={null}>
          <PhotoLightboxModal
            photos={sortPhotosChronologically(photoLogs)}
            currentPhotoId={ctrl.lightboxLog.id}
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
        </Suspense>
      )}

      {ctrl.challengeModalOpen && (
        <Suspense fallback={null}>
          <ChallengeFormModal
            key={ctrl.editingChallenge?.id ?? 'new'}
            open={ctrl.challengeModalOpen}
            mode={session.mode}
            isTimeRace={isTimeRace}
            sessionDurationSeconds={Math.max(60, session.duration_seconds)}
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
        </Suspense>
      )}

      {ctrl.inviteOpen && (
        <Suspense fallback={null}>
          <InviteModal
            open={ctrl.inviteOpen}
            onClose={() => ctrl.setInviteOpen(false)}
            sessionTitle={session.title}
            inviteCode={session.invite_code}
          />
        </Suspense>
      )}

      {ctrl.settingsOpen && (
        <Suspense fallback={null}>
          <SessionSettingsModal
            key={`${session.id}-${session.duration_seconds}-${session.title}`}
            open={ctrl.settingsOpen}
            session={session}
            onClose={() => ctrl.setSettingsOpen(false)}
            onSave={ctrl.handleSaveSettings}
          />
        </Suspense>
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
