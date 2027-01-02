import { useCallback, useState } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import type { QueryClient } from '@tanstack/react-query';
import {
  dataService,
  type SessionDetailsUpdate,
  type SessionStatusAction,
} from '../../services/dataService';
import type {
  Challenge,
  CreateChallengeDraft,
  Profile,
  ProgressLog,
  SessionBundle,
} from '../../types';
import { getActiveLogs } from '../../lib/stats';
import { clearSessionStopwatches } from '../../lib/stopwatch';
import type { SessionConfirmDialogState, SessionTabKey } from './sessionControllerTypes';

export interface UseSessionManagementActionsParams {
  bundle: SessionBundle | null;
  profile: Profile | null;
  editingChallenge: Challenge | null;
  setEditingChallenge: (ch: Challenge | null) => void;
  setManageMode: (v: boolean) => void;
  setActiveTab: (tab: SessionTabKey) => void;
  queryClient: QueryClient;
  navigate: NavigateFunction;
  showToast: (text: string, log?: ProgressLog) => void;
  invalidateSessionLists: () => void;
  refreshBundle: () => Promise<SessionBundle | null>;
}

export function useSessionManagementActions({
  bundle,
  profile,
  editingChallenge,
  setEditingChallenge,
  setManageMode,
  setActiveTab,
  queryClient,
  navigate,
  showToast,
  invalidateSessionLists,
  refreshBundle,
}: UseSessionManagementActionsParams) {
  const [confirmDialog, setConfirmDialog] = useState<SessionConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [addedFriendIds, setAddedFriendIds] = useState<Set<string>>(() => new Set());

  const handleStatusChange = useCallback(
    async (action: SessionStatusAction) => {
      if (!bundle) return;
      const { session } = bundle;
      if (action === 'complete') {
        setConfirmDialog({
          title: 'Clôturer la session ?',
          description:
            'Terminer définitivement la session ? Elle passera dans l’historique avec son bilan final.',
          confirmLabel: 'Terminer la session',
          variant: 'primary',
          onConfirm: async () => {
            clearSessionStopwatches(session.id);
            setManageMode(false);
            await dataService.updateSessionStatus(session, 'complete');
            invalidateSessionLists();
            await refreshBundle();
            setActiveTab('recap');
          },
        });
        return;
      }
      await dataService.updateSessionStatus(session, action);
      invalidateSessionLists();
      await refreshBundle();
    },
    [bundle, setManageMode, invalidateSessionLists, refreshBundle, setActiveTab],
  );

  const handleSaveChallengeModal = useCallback(
    async (draft: CreateChallengeDraft) => {
      if (!bundle) return;
      if (editingChallenge) {
        await dataService.updateChallenge(editingChallenge.id, draft);
        showToast(`Défi « ${draft.title} » mis à jour !`);
      } else {
        await dataService.addChallengeToSession(bundle.session.id, draft, bundle.challenges.length);
        showToast(`Défi « ${draft.title} » ajouté !`);
      }
      setEditingChallenge(null);
      invalidateSessionLists();
      await refreshBundle();
    },
    [
      bundle,
      editingChallenge,
      setEditingChallenge,
      showToast,
      invalidateSessionLists,
      refreshBundle,
    ],
  );

  const handleDeleteChallenge = useCallback(
    (challenge: Challenge) => {
      if (!bundle) return;
      const activeLogsList = getActiveLogs(bundle.logs);
      const chLogsCount = activeLogsList.filter((l) => l.challenge_id === challenge.id).length;
      const msg =
        chLogsCount > 0
          ? `Supprimer « ${challenge.title} » ? Les ${chLogsCount} entrée(s) enregistrée(s) sur ce défi seront aussi supprimées.`
          : `Supprimer le défi « ${challenge.title} » ?`;
      setConfirmDialog({
        title: 'Supprimer ce défi ?',
        description: msg,
        confirmLabel: 'Supprimer',
        variant: 'danger',
        onConfirm: async () => {
          await dataService.deleteChallenge(challenge.id);
          showToast(`Défi « ${challenge.title} » supprimé.`);
          invalidateSessionLists();
          await refreshBundle();
        },
      });
    },
    [bundle, showToast, invalidateSessionLists, refreshBundle],
  );

  const handleMoveChallenge = useCallback(
    async (challenge: Challenge, direction: -1 | 1) => {
      if (!bundle) return;
      const { session, challenges } = bundle;
      const idx = challenges.findIndex((c) => c.id === challenge.id);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= challenges.length) return;
      const reordered = [...challenges];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(targetIdx, 0, moved);
      await dataService.reorderChallenges(
        session.id,
        reordered.map((c) => c.id),
      );
      await refreshBundle();
    },
    [bundle, refreshBundle],
  );

  const handleSaveSettings = useCallback(
    async (updates: SessionDetailsUpdate) => {
      if (!bundle) return;
      await dataService.updateSessionDetails(bundle.session, updates);
      showToast('Paramètres de la session mis à jour !');
      invalidateSessionLists();
      await refreshBundle();
    },
    [bundle, showToast, invalidateSessionLists, refreshBundle],
  );

  const handleDeleteSession = useCallback(() => {
    if (!bundle) return;
    const targetSessionId = bundle.session.id;
    setConfirmDialog({
      title: 'Supprimer la session ?',
      description: 'Supprimer définitivement cette session et toutes ses données ?',
      confirmLabel: 'Supprimer',
      variant: 'danger',
      onConfirm: async () => {
        clearSessionStopwatches(targetSessionId);
        await dataService.deleteSession(targetSessionId);
        queryClient.removeQueries({ queryKey: ['sessionBundle', targetSessionId] });
        invalidateSessionLists();
        navigate('/');
      },
    });
  }, [bundle, queryClient, invalidateSessionLists, navigate]);

  const handleAddFriendFromSession = useCallback(
    async (targetUserId: string) => {
      if (!profile) return;
      await dataService.sendFriendRequestById(profile.id, targetUserId);
      setAddedFriendIds((prev) => new Set(prev).add(targetUserId));
      showToast('Demande d’ami envoyée !');
    },
    [profile, showToast],
  );

  const handleConfirmDialog = useCallback(async () => {
    if (!confirmDialog) return;
    setConfirmLoading(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setConfirmLoading(false);
    }
  }, [confirmDialog]);

  return {
    confirmDialog,
    setConfirmDialog,
    confirmLoading,
    handleConfirmDialog,
    addedFriendIds,
    handleStatusChange,
    handleSaveChallengeModal,
    handleDeleteChallenge,
    handleMoveChallenge,
    handleSaveSettings,
    handleDeleteSession,
    handleAddFriendFromSession,
  };
}
