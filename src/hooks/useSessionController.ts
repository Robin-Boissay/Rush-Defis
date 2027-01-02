import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { Challenge, ProgressLog, SessionBundle } from '../types';
import { useOfflineQueueCount } from '../lib/offlineQueue';
import {
  QUERY_STALE_TIME_MS,
  type SessionTabKey,
  type SessionToastState,
} from './session/sessionControllerTypes';
import { useSessionPresence } from './session/useSessionPresence';
import { useSessionAlertsAndVictory } from './session/useSessionAlertsAndVictory';
import { useSessionProgressMutations } from './session/useSessionProgressMutations';
import { useSessionManagementActions } from './session/useSessionManagementActions';
import { useSessionDerivedState } from './session/useSessionDerivedState';

export type {
  SessionTabKey,
  CategoryFilter,
  ScopeFilter,
  LogProgressParams,
  SessionConfirmDialogState,
  SessionToastState,
} from './session/sessionControllerTypes';

export function useSessionController(sessionId: string | undefined) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const profileId = profile?.id;
  const profileName = profile?.display_name;
  const profileAvatarUrl = profile?.avatar_url ?? null;

  const [activeTab, setActiveTab] = useState<SessionTabKey>('challenges');
  const [manageMode, setManageMode] = useState(false);
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [editingChallenge, setEditingChallenge] = useState<Challenge | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxLog, setLightboxLog] = useState<ProgressLog | null>(null);
  const [lightboxAutoplay, setLightboxAutoplay] = useState(false);
  const [toast, setToast] = useState<SessionToastState | null>(null);

  const mountedRef = useRef(true);
  const currentSessionIdRef = useRef<string | undefined>(sessionId);
  const autoSwitchedCompletedRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pendingOfflineCount = useOfflineQueueCount(sessionId);
  const prevPendingOfflineCountRef = useRef(pendingOfflineCount);

  const sessionBundleQuery = useQuery<SessionBundle | null>({
    queryKey: ['sessionBundle', sessionId],
    queryFn: () => dataService.getSessionBundle(sessionId!),
    enabled: Boolean(sessionId),
    staleTime: QUERY_STALE_TIME_MS,
  });

  const mySessionsQuery = useQuery<SessionBundle[]>({
    queryKey: ['mySessions', profile?.id],
    queryFn: () => dataService.listMySessions(profile!.id),
    enabled: Boolean(profile?.id),
    staleTime: QUERY_STALE_TIME_MS,
  });

  const bundle = sessionBundleQuery.data ?? null;
  const historicalBundles = useMemo(() => mySessionsQuery.data ?? [], [mySessionsQuery.data]);
  const loading = Boolean(sessionId) && sessionBundleQuery.isLoading && !sessionBundleQuery.data;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    currentSessionIdRef.current = sessionId;
    setManageMode(false);
    setActiveTab('challenges');
  }, [sessionId]);

  // Ouvrir directement sur l'onglet Stats quand une session est déjà terminée
  useEffect(() => {
    if (!bundle) return;
    if (
      bundle.session.status === 'completed' &&
      !autoSwitchedCompletedRef.current.has(bundle.session.id)
    ) {
      autoSwitchedCompletedRef.current.add(bundle.session.id);
      setActiveTab((prev) => (prev === 'challenges' ? 'recap' : prev));
    }
  }, [bundle]);

  const invalidateSessionLists = useCallback(() => {
    if (profileId) {
      void queryClient.invalidateQueries({ queryKey: ['mySessions', profileId] });
      void queryClient.invalidateQueries({ queryKey: ['sessionSummaries', profileId] });
    } else {
      void queryClient.invalidateQueries({ queryKey: ['mySessions'] });
      void queryClient.invalidateQueries({ queryKey: ['sessionSummaries'] });
    }
  }, [queryClient, profileId]);

  const refreshBundle = useCallback(async (): Promise<SessionBundle | null> => {
    if (!sessionId) return null;
    return queryClient.fetchQuery<SessionBundle | null>({
      queryKey: ['sessionBundle', sessionId],
      queryFn: () => dataService.getSessionBundle(sessionId),
      staleTime: 0,
    });
  }, [queryClient, sessionId]);

  // Abonnement Realtime Supabase / DemoStore (déjà debouncé 250ms + resync auto dans le repository)
  useEffect(() => {
    if (!sessionId) return;
    return dataService.subscribeSession(sessionId, () => {
      void queryClient.invalidateQueries({ queryKey: ['sessionBundle', sessionId] });
    });
  }, [sessionId, queryClient]);

  // Re-synchroniser le bundle dès que des actions hors-ligne ont été vidées de la file
  useEffect(() => {
    const prev = prevPendingOfflineCountRef.current;
    prevPendingOfflineCountRef.current = pendingOfflineCount;
    if (sessionId && pendingOfflineCount < prev) {
      void queryClient.invalidateQueries({ queryKey: ['sessionBundle', sessionId] });
      invalidateSessionLists();
    }
  }, [pendingOfflineCount, sessionId, queryClient, invalidateSessionLists]);

  // Horloge live 1s
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const showToast = useCallback((text: string, log?: ProgressLog) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ text, log });
    toastTimerRef.current = setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5500);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const handleToggleManageMode = useCallback(() => {
    setManageMode((prev) => {
      const next = !prev;
      if (next && bundle?.session.status !== 'waiting') {
        setActiveTab('challenges');
      }
      return next;
    });
  }, [bundle]);

  const { presenceMembers } = useSessionPresence({
    sessionId,
    profileId,
    profileName,
    profileAvatarUrl,
    challenges: bundle?.challenges,
    hasBundle: Boolean(bundle),
    mountedRef,
  });

  const {
    alertPrefs,
    alertPrefsRef,
    updateAlertPrefs,
    notifPermission,
    handleToggleNotifications,
    countdownDismissed,
    setCountdownDismissed,
    celebration,
    triggerCelebration,
    dismissCelebration,
    victoryModalOpen,
    victorySummary,
    handleCloseVictoryModal,
    handleViewVictoryRecap,
    lastPhotoOpportunity,
    handleTakeLastPhotoAndComplete,
    handleCompleteNowFromPhotoPrompt,
  } = useSessionAlertsAndVictory({
    sessionId,
    bundle,
    profile,
    nowMs,
    mountedRef,
    currentSessionIdRef,
    queryClient,
    showToast,
    dismissToast,
    invalidateSessionLists,
    refreshBundle,
    setManageMode,
    setActiveTab,
  });

  const { handleLog, handleUndo, handleToggleReaction } = useSessionProgressMutations({
    sessionId,
    bundle,
    profile,
    historicalBundles,
    queryClient,
    alertPrefsRef,
    showToast,
    dismissToast,
    invalidateSessionLists,
    refreshBundle,
    triggerCelebration,
  });

  const {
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
  } = useSessionManagementActions({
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
  });

  const {
    filterScope,
    setFilterScope,
    filterCategory,
    setFilterCategory,
    showCompleted,
    setShowCompleted,
    filtersOpen,
    setFiltersOpen,
    searchQuery,
    setSearchQuery,
    resetFilters,
    focusChallengeByTitle,
    challengeCompletionMap,
    activeLogs,
    photoLogs,
    standings,
    derived,
    challengeFilters,
  } = useSessionDerivedState({
    sessionId,
    bundle,
    profile,
    nowMs,
    manageMode,
    setActiveTab,
  });

  return {
    profile,
    navigate,
    bundle,
    loading,
    nowMs,
    activeTab,
    setActiveTab,
    manageMode,
    setManageMode,
    handleToggleManageMode,
    challengeModalOpen,
    setChallengeModalOpen,
    editingChallenge,
    setEditingChallenge,
    filterScope,
    setFilterScope,
    filterCategory,
    setFilterCategory,
    showCompleted,
    setShowCompleted,
    filtersOpen,
    setFiltersOpen,
    searchQuery,
    setSearchQuery,
    resetFilters,
    focusChallengeByTitle,
    challengeFilters,
    alertPrefs,
    updateAlertPrefs,
    notifPermission,
    handleToggleNotifications,
    countdownDismissed,
    setCountdownDismissed,
    inviteOpen,
    setInviteOpen,
    settingsOpen,
    setSettingsOpen,
    lightboxLog,
    setLightboxLog,
    lightboxAutoplay,
    setLightboxAutoplay,
    confirmDialog,
    setConfirmDialog,
    confirmLoading,
    handleConfirmDialog,
    toast,
    showToast,
    dismissToast,
    celebration,
    dismissCelebration,
    addedFriendIds,
    victoryModalOpen,
    victorySummary,
    handleCloseVictoryModal,
    handleViewVictoryRecap,
    lastPhotoOpportunity,
    handleTakeLastPhotoAndComplete,
    handleCompleteNowFromPhotoPrompt,
    presenceMembers,
    pendingOfflineCount,
    challengeCompletionMap,
    activeLogs,
    photoLogs,
    standings,
    derived,
    refreshBundle,
    handleLog,
    handleUndo,
    handleToggleReaction,
    handleStatusChange,
    handleSaveChallengeModal,
    handleDeleteChallenge,
    handleMoveChallenge,
    handleSaveSettings,
    handleDeleteSession,
    handleAddFriendFromSession,
  };
}
