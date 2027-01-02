import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type {
  Challenge,
  CreateChallengeDraft,
  ProgressLog,
  ProgressLogReaction,
  ReactionEmoji,
  SessionBundle,
} from '../types';
import type { SessionDetailsUpdate, SessionStatusAction } from '../services/dataService';
import {
  canLogProgressForSession,
  computeChallengeRatioForViewer,
  computeSessionGlobalPace,
  computeStandings,
  computeVictorySummary,
  detectPersonalRecord,
  getActiveLogs,
  getCurrentPhotoSlot,
  getNextPhotoSlotCountdown,
  getPendingLastPhotoOpportunity,
  getSessionElapsedSeconds,
  getSessionRemainingSeconds,
  isSessionFullyCompleted,
  sortChallengesByCompletion,
} from '../lib/stats';
import { formatChallengeValue, formatMinutesSeconds } from '../lib/format';
import type { CompressedImage } from '../lib/imageCompression';
import {
  getNotificationPermission,
  isNotificationSupported,
  loadAlertPreferences,
  playCelebrationAlert,
  playCountdownFinishedAlert,
  playPhotoSlotAlert,
  requestNotificationPermission,
  saveAlertPreferences,
  sendPwaNotification,
  triggerVibration,
  type AlertPreferences,
} from '../lib/alerts';
import {
  clearSessionStopwatches,
  hasAnyRunningStopwatch,
  loadPersistedStopwatch,
} from '../lib/stopwatch';
import { useWakeLock } from '../lib/wakeLock';
import {
  enqueueOfflineAction,
  isLikelyNetworkError,
  removeOfflineAction,
  useOfflineQueueCount,
} from '../lib/offlineQueue';
import {
  subscribeSessionPresence,
  type ActiveStopwatchPresence,
  type SessionPresenceHandle,
  type SessionPresenceMember,
} from '../lib/presence';
import type { CelebrationEvent } from '../components/CelebrationOverlay';

export type SessionTabKey = 'challenges' | 'leaderboard' | 'feed' | 'photos' | 'recap';
export type CategoryFilter = 'all' | 'sport' | 'gaming' | 'fun' | 'other';
export type ScopeFilter = 'all' | 'collective' | 'individual';

export interface LogProgressParams {
  challenge: Challenge;
  deltaValue: number;
  slotIndex?: number | null;
  note?: string | null;
  compressedPhoto?: CompressedImage | null;
}

export interface SessionConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'danger' | 'primary';
  onConfirm: () => Promise<void>;
}

export interface SessionToastState {
  text: string;
  log?: ProgressLog;
}

const OPTIMISTIC_LOG_PREFIX = 'optimistic-';
const QUERY_STALE_TIME_MS = 30_000;

function isOptimisticLogId(logId: string): boolean {
  return logId.startsWith(OPTIMISTIC_LOG_PREFIX);
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === 'string' && err.trim()) return err;
  return fallback;
}

function findActiveStopwatchPresence(
  sessionId: string,
  challenges: ReadonlyArray<Challenge>,
): ActiveStopwatchPresence | null {
  let active: ActiveStopwatchPresence | null = null;
  for (const ch of challenges) {
    if (ch.type !== 'timer') continue;
    const sw = loadPersistedStopwatch(sessionId, ch.id);
    if (!sw.running || sw.startedAtMs === null) continue;
    if (!active || sw.startedAtMs >= active.startedAtMs) {
      active = {
        challengeId: ch.id,
        challengeTitle: ch.title,
        startedAtMs: sw.startedAtMs,
        baseSeconds: sw.baseSeconds,
      };
    }
  }
  return active;
}

function serializeStopwatchPresence(sw: ActiveStopwatchPresence | null): string {
  if (!sw) return '';
  return `${sw.challengeId}:${sw.challengeTitle}:${sw.startedAtMs}:${sw.baseSeconds}`;
}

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

  // Filtres & recherche défis
  const [filterScope, setFilterScope] = useState<ScopeFilter>('all');
  const [filterCategory, setFilterCategory] = useState<CategoryFilter>('all');
  const [showCompleted, setShowCompleted] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(() => loadAlertPreferences());
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());
  const [countdownDismissed, setCountdownDismissed] = useState(false);
  const [anyStopwatchRunning, setAnyStopwatchRunning] = useState(() =>
    sessionId ? hasAnyRunningStopwatch(sessionId) : false,
  );

  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxLog, setLightboxLog] = useState<ProgressLog | null>(null);
  const [lightboxAutoplay, setLightboxAutoplay] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<SessionConfirmDialogState | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [toast, setToast] = useState<SessionToastState | null>(null);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [addedFriendIds, setAddedFriendIds] = useState<Set<string>>(() => new Set());
  const [victoryModalOpen, setVictoryModalOpen] = useState(false);
  const [presenceMembers, setPresenceMembers] = useState<SessionPresenceMember[]>([]);

  const lastSeenPhotoSlotsRef = useRef<Map<string, number>>(new Map());
  const countdownAlertedRef = useRef(false);
  const celebrationIdRef = useRef(0);
  const mountedRef = useRef(true);
  const currentSessionIdRef = useRef<string | undefined>(sessionId);
  const alertPrefsRef = useRef<AlertPreferences>(alertPrefs);
  const observedActiveSessionIdsRef = useRef<Set<string>>(new Set());
  const autoCompletingSessionIdsRef = useRef<Set<string>>(new Set());
  const celebratedSessionIdsRef = useRef<Set<string>>(new Set());
  const autoSwitchedCompletedRef = useRef<Set<string>>(new Set());
  const lastOptimisticTsRef = useRef(0);
  const optimisticToQueueIdRef = useRef<Map<string, string>>(new Map());
  const cancelledOptimisticIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const presenceHandleRef = useRef<SessionPresenceHandle | null>(null);
  const lastSentStopwatchSigRef = useRef<string>('');
  const challengesRef = useRef<Challenge[]>([]);

  const pendingOfflineCount = useOfflineQueueCount(sessionId);
  const prevPendingOfflineCountRef = useRef(pendingOfflineCount);

  // Maintenir l'écran allumé tant qu'un chrono tourne dans cette session
  useWakeLock(anyStopwatchRunning);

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
  const historicalBundles = useMemo(
    () => mySessionsQuery.data ?? [],
    [mySessionsQuery.data],
  );
  const loading = Boolean(sessionId) && sessionBundleQuery.isLoading && !sessionBundleQuery.data;

  useEffect(() => {
    challengesRef.current = bundle?.challenges ?? [];
  }, [bundle?.challenges]);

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
    alertPrefsRef.current = alertPrefs;
  }, [alertPrefs]);

  useEffect(() => {
    currentSessionIdRef.current = sessionId;
    setVictoryModalOpen(false);
    setManageMode(false);
    setCountdownDismissed(false);
    setActiveTab('challenges');
    setFiltersOpen(false);
    setShowCompleted(false);
    setFilterScope('all');
    setFilterCategory('all');
    setSearchQuery('');
    lastSeenPhotoSlotsRef.current.clear();
    countdownAlertedRef.current = false;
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

  // Surveillance locale des chronos actifs (Wake Lock)
  useEffect(() => {
    if (!sessionId) return;
    const syncStopwatchStatus = () => {
      setAnyStopwatchRunning(hasAnyRunningStopwatch(sessionId));
    };
    syncStopwatchStatus();
    window.addEventListener('rush-defis-stopwatch-update', syncStopwatchStatus);
    return () => window.removeEventListener('rush-defis-stopwatch-update', syncStopwatchStatus);
  }, [sessionId]);

  // Présence en direct + diffusion des chronos actifs
  const hasBundle = Boolean(bundle);

  const pushActiveStopwatchToPresence = useCallback(() => {
    if (!sessionId || !presenceHandleRef.current) return;
    const activeSw = findActiveStopwatchPresence(sessionId, challengesRef.current);
    const sig = serializeStopwatchPresence(activeSw);
    if (sig === lastSentStopwatchSigRef.current) return;
    lastSentStopwatchSigRef.current = sig;
    presenceHandleRef.current.updateStopwatch(activeSw);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !profileId || !profileName || !hasBundle) {
      setPresenceMembers([]);
      return;
    }

    const initialStopwatch = findActiveStopwatchPresence(sessionId, challengesRef.current);
    lastSentStopwatchSigRef.current = serializeStopwatchPresence(initialStopwatch);

    const handle = subscribeSessionPresence({
      sessionId,
      self: {
        userId: profileId,
        displayName: profileName,
        avatarUrl: profileAvatarUrl,
        activeStopwatch: initialStopwatch,
      },
      onSync: (members) => {
        if (mountedRef.current) {
          setPresenceMembers(members);
        }
      },
    });
    presenceHandleRef.current = handle;

    window.addEventListener('rush-defis-stopwatch-update', pushActiveStopwatchToPresence);
    return () => {
      window.removeEventListener('rush-defis-stopwatch-update', pushActiveStopwatchToPresence);
      handle.unsubscribe();
      if (presenceHandleRef.current === handle) {
        presenceHandleRef.current = null;
      }
      lastSentStopwatchSigRef.current = '';
      setPresenceMembers([]);
    };
  }, [
    sessionId,
    profileId,
    profileName,
    profileAvatarUrl,
    hasBundle,
    pushActiveStopwatchToPresence,
  ]);

  // Mettre à jour le titre/statut du chrono diffusé si la liste des défis évolue
  useEffect(() => {
    if (!hasBundle) return;
    pushActiveStopwatchToPresence();
  }, [bundle?.challenges, hasBundle, pushActiveStopwatchToPresence]);

  const showToast = useCallback((text: string, log?: ProgressLog) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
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

  const triggerCelebration = useCallback(
    (kind: CelebrationEvent['kind'], title: string, subtitle?: string) => {
      celebrationIdRef.current += 1;
      setCelebration({ id: celebrationIdRef.current, kind, title, subtitle });
      playCelebrationAlert(kind === 'session', alertPrefsRef.current);
    },
    [],
  );

  const dismissCelebration = useCallback(() => {
    setCelebration(null);
  }, []);

  // Alertes automatiques : nouveau créneau photo horaire & fin du compte à rebours global
  useEffect(() => {
    if (!bundle || bundle.session.status !== 'active') return;
    const { session, challenges, logs } = bundle;
    const activeLogsList = getActiveLogs(logs);

    const photoChallenges = challenges.filter((c) => c.type === 'photo_periodic');
    for (const ch of photoChallenges) {
      const slot = getCurrentPhotoSlot(session, ch, nowMs);
      const prev = lastSeenPhotoSlotsRef.current.get(ch.id);
      if (prev === undefined) {
        lastSeenPhotoSlotsRef.current.set(ch.id, slot);
        continue;
      }
      if (slot > prev) {
        lastSeenPhotoSlotsRef.current.set(ch.id, slot);
        const alreadyFilled = activeLogsList.some(
          (l) => l.challenge_id === ch.id && l.slot_index === slot,
        );
        if (!alreadyFilled) {
          playPhotoSlotAlert(alertPrefs);
          void sendPwaNotification(
            `Créneau photo H${slot} !`,
            `Pensez à poster la photo de cette heure pour « ${ch.title} ».`,
            `photo-${session.id}-${ch.id}-${slot}`,
            alertPrefs,
          );
          showToast(`Nouveau créneau photo H${slot} pour « ${ch.title} » !`);
        }
      }
    }

    const rem = getSessionRemainingSeconds(session, nowMs);
    if (rem > 0) {
      countdownAlertedRef.current = false;
    } else if (!countdownAlertedRef.current) {
      countdownAlertedRef.current = true;
      playCountdownFinishedAlert(alertPrefs);
      void sendPwaNotification(
        'Temps écoulé !',
        `Le compte à rebours de « ${session.title} » est arrivé à 00:00:00.`,
        `countdown-end-${session.id}`,
        alertPrefs,
      );
      showToast('Temps écoulé ! Vous pouvez clôturer la session.');
    }
  }, [bundle, nowMs, alertPrefs, showToast]);

  const updateAlertPrefs = useCallback((patch: Partial<AlertPreferences>) => {
    setAlertPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveAlertPreferences(next);
      return next;
    });
  }, []);

  const handleToggleNotifications = useCallback(async () => {
    if (!isNotificationSupported()) {
      showToast('Notifications PWA non supportées par ce navigateur.');
      return;
    }
    if (alertPrefsRef.current.notificationsEnabled) {
      updateAlertPrefs({ notificationsEnabled: false });
      showToast('Notifications PWA désactivées.');
      return;
    }
    const perm = await requestNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      updateAlertPrefs({ notificationsEnabled: true });
      showToast('Notifications PWA activées pour les rappels photo et fin de chrono !');
    } else {
      updateAlertPrefs({ notificationsEnabled: false });
      showToast('Permission de notification refusée dans le navigateur.');
    }
  }, [showToast, updateAlertPrefs]);

  const finalizeAutoCompleteSession = useCallback(
    async (targetSessionId: string) => {
      if (autoCompletingSessionIdsRef.current.has(targetSessionId)) return;
      autoCompletingSessionIdsRef.current.add(targetSessionId);

      try {
        const { session: completedSession } =
          await dataService.autoCompleteSession(targetSessionId);
        if (!mountedRef.current || currentSessionIdRef.current !== targetSessionId) return;

        clearSessionStopwatches(targetSessionId);
        setManageMode(false);
        dismissToast();
        setCelebration(null);
        queryClient.setQueryData<SessionBundle | null>(
          ['sessionBundle', targetSessionId],
          (prev) =>
            prev && prev.session.id === targetSessionId
              ? { ...prev, session: completedSession }
              : prev,
        );
        setActiveTab('recap');

        if (!celebratedSessionIdsRef.current.has(targetSessionId)) {
          celebratedSessionIdsRef.current.add(targetSessionId);
          setVictoryModalOpen(true);
          playCelebrationAlert(true, alertPrefsRef.current);
        }

        invalidateSessionLists();
        await queryClient.invalidateQueries({ queryKey: ['sessionBundle', targetSessionId] });
      } catch (err) {
        autoCompletingSessionIdsRef.current.delete(targetSessionId);
        throw err;
      }
    },
    [dismissToast, invalidateSessionLists, queryClient],
  );

  // Clôture automatique à 100 % et célébration de victoire (synchro Realtime + anti double-déclenchement)
  useEffect(() => {
    if (!bundle) return;
    const targetSessionId = bundle.session.id;
    const status = bundle.session.status;
    const fullyCompleted = isSessionFullyCompleted(bundle);

    if (status === 'active') {
      observedActiveSessionIdsRef.current.add(targetSessionId);
    }

    // Ne jamais clôturer automatiquement côté serveur tant qu'un log optimiste n'est pas confirmé
    const hasPendingOptimisticLogs = bundle.logs.some(
      (log) => !log.deleted_at && isOptimisticLogId(log.id),
    );

    if (status === 'active' && fullyCompleted && !hasPendingOptimisticLogs) {
      const pendingLastPhoto = getPendingLastPhotoOpportunity(bundle, Date.now());
      if (pendingLastPhoto) return;

      void finalizeAutoCompleteSession(targetSessionId).catch(() => {});
      return;
    }

    if (
      status === 'completed' &&
      fullyCompleted &&
      observedActiveSessionIdsRef.current.has(targetSessionId) &&
      !celebratedSessionIdsRef.current.has(targetSessionId)
    ) {
      celebratedSessionIdsRef.current.add(targetSessionId);
      clearSessionStopwatches(targetSessionId);
      setManageMode(false);
      dismissToast();
      setCelebration(null);
      setActiveTab('recap');
      setVictoryModalOpen(true);
      playCelebrationAlert(true, alertPrefsRef.current);
    }
  }, [bundle, dismissToast, finalizeAutoCompleteSession]);

  const isActiveAndFullyCompleted = useMemo(
    () =>
      Boolean(
        bundle &&
          bundle.session.status === 'active' &&
          !bundle.logs.some((l) => !l.deleted_at && isOptimisticLogId(l.id)) &&
          isSessionFullyCompleted(bundle),
      ),
    [bundle],
  );

  const lastPhotoOpportunity = useMemo(() => {
    if (!bundle || !isActiveAndFullyCompleted) return null;
    return getPendingLastPhotoOpportunity(bundle, nowMs);
  }, [bundle, isActiveAndFullyCompleted, nowMs]);

  const handleTakeLastPhotoAndComplete = useCallback(
    async (params: { compressedPhoto: CompressedImage; note: string }) => {
      if (!bundle || !profile || !lastPhotoOpportunity) return;
      const targetSessionId = bundle.session.id;
      const trimmedNote = params.note.trim();

      try {
        await dataService.addProgressLog({
          sessionId: targetSessionId,
          challengeId: lastPhotoOpportunity.challenge.id,
          userId: profile.id,
          deltaValue: 1,
          slotIndex: lastPhotoOpportunity.nextSlot,
          note:
            trimmedNote ||
            `Dernière photo avant clôture (H${lastPhotoOpportunity.nextSlot})`,
          compressedPhoto: params.compressedPhoto,
        });
      } catch (err) {
        const latest = await refreshBundle();
        if (latest?.session.status === 'completed') {
          return;
        }
        throw err;
      }

      await finalizeAutoCompleteSession(targetSessionId);
    },
    [bundle, profile, lastPhotoOpportunity, refreshBundle, finalizeAutoCompleteSession],
  );

  const handleCompleteNowFromPhotoPrompt = useCallback(async () => {
    if (!bundle) return;
    await finalizeAutoCompleteSession(bundle.session.id);
  }, [bundle, finalizeAutoCompleteSession]);

  const victorySummary = useMemo(() => {
    if (!bundle || !victoryModalOpen) return null;
    return computeVictorySummary(bundle);
  }, [bundle, victoryModalOpen]);

  const handleCloseVictoryModal = useCallback(() => {
    setVictoryModalOpen(false);
  }, []);

  const handleViewVictoryRecap = useCallback(() => {
    setVictoryModalOpen(false);
    setActiveTab('recap');
  }, []);

  // ======================== MUTATIONS OPTIMISTES & HORS-LIGNE ========================

  const handleLog = useCallback(
    async (params: LogProgressParams) => {
      if (!bundle || !profile || !sessionId) return;
      if (!canLogProgressForSession(bundle.session)) {
        showToast('Lance la session avant de remplir les défis !');
        return;
      }

      const currentBundle =
        queryClient.getQueryData<SessionBundle | null>(['sessionBundle', sessionId]) ?? bundle;
      const wasChallengeDone =
        computeChallengeRatioForViewer(currentBundle, params.challenge, profile.id) >= 1;
      const wasSessionDone = isSessionFullyCompleted(currentBundle);

      const label =
        params.challenge.type === 'boolean'
          ? `${params.challenge.title} validé !`
          : params.challenge.type === 'photo_periodic'
            ? `Photo H${params.slotIndex || 1} ajoutée !`
            : `+${formatChallengeValue(params.challenge.type, params.deltaValue, params.challenge.unit)} sur ${params.challenge.title}`;

      const hasBinaryPhoto = Boolean(params.compressedPhoto);
      let optimisticId: string | null = null;
      let optimisticLog: ProgressLog | null = null;

      if (!hasBinaryPhoto) {
        const nextTs = Math.max(Date.now(), lastOptimisticTsRef.current + 1);
        lastOptimisticTsRef.current = nextTs;
        optimisticId = `${OPTIMISTIC_LOG_PREFIX}${nextTs}`;
        optimisticLog = {
          id: optimisticId,
          session_id: currentBundle.session.id,
          challenge_id: params.challenge.id,
          user_id: profile.id,
          delta_value: params.deltaValue,
          slot_index: params.slotIndex ?? null,
          note: params.note?.trim() ? params.note.trim() : null,
          photo_path: null,
          photo_url: null,
          created_at: new Date(nextTs).toISOString(),
          deleted_at: null,
        };

        let optimisticBundle: SessionBundle | null = null;
        queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
          if (!prev) return prev;
          optimisticBundle = { ...prev, logs: [...prev.logs, optimisticLog!] };
          return optimisticBundle;
        });

        triggerVibration(18, alertPrefsRef.current);

        const optimisticWillAutoComplete =
          Boolean(optimisticBundle) &&
          optimisticBundle!.session.status === 'active' &&
          isSessionFullyCompleted(optimisticBundle!);

        if (!optimisticWillAutoComplete) {
          showToast(label, optimisticLog);
        }
      }

      try {
        const created = await dataService.addProgressLog({
          sessionId: currentBundle.session.id,
          challengeId: params.challenge.id,
          userId: profile.id,
          deltaValue: params.deltaValue,
          slotIndex: params.slotIndex,
          note: params.note,
          compressedPhoto: params.compressedPhoto,
        });

        // Si l'utilisateur a déjà annulé le log optimiste pendant l'appel réseau
        if (optimisticId && cancelledOptimisticIdsRef.current.has(optimisticId)) {
          cancelledOptimisticIdsRef.current.delete(optimisticId);
          const deletedAt = new Date().toISOString();
          queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
            if (!prev) return prev;
            const cleaned = prev.logs.filter((l) => l.id !== optimisticId && l.id !== created.id);
            return {
              ...prev,
              logs: [...cleaned, { ...created, deleted_at: deletedAt }],
            };
          });
          try {
            await dataService.undoProgressLog(created.id);
          } catch (undoErr) {
            if (isLikelyNetworkError(undoErr)) {
              enqueueOfflineAction({
                type: 'undo_log',
                sessionId: currentBundle.session.id,
                logId: created.id,
              });
            }
          }
          invalidateSessionLists();
          return;
        }

        let updatedBundle: SessionBundle | null = null;
        queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
          if (!prev) return prev;
          const withoutOptimistic = optimisticId
            ? prev.logs.filter((l) => l.id !== optimisticId)
            : prev.logs;
          const alreadyExists = withoutOptimistic.some((l) => l.id === created.id);
          const nextLogs = alreadyExists
            ? withoutOptimistic.map((l) => (l.id === created.id ? created : l))
            : [...withoutOptimistic, created];
          updatedBundle = { ...prev, logs: nextLogs };
          return updatedBundle;
        });

        const refreshed = updatedBundle ?? (await refreshBundle());
        invalidateSessionLists();

        const willAutoComplete =
          Boolean(refreshed) &&
          refreshed!.session.status === 'active' &&
          !refreshed!.logs.some((l) => !l.deleted_at && isOptimisticLogId(l.id)) &&
          isSessionFullyCompleted(refreshed!);

        if (!willAutoComplete) {
          showToast(label, created);
        }

        if (refreshed) {
          const updatedChallenge =
            refreshed.challenges.find((c) => c.id === params.challenge.id) || params.challenge;
          const isChallengeNowDone =
            !wasChallengeDone &&
            computeChallengeRatioForViewer(refreshed, updatedChallenge, profile.id) >= 1;
          const isSessionNowDone = !wasSessionDone && isSessionFullyCompleted(refreshed);

          const mergedBundles = [
            ...historicalBundles.filter((b) => b.session.id !== refreshed.session.id),
            refreshed,
          ];
          queryClient.setQueryData<SessionBundle[]>(['mySessions', profile.id], mergedBundles);

          const recordHit = detectPersonalRecord({
            userId: profile.id,
            challenge: updatedChallenge,
            deltaValue: params.deltaValue,
            bundles: mergedBundles,
            excludeLogId: created.id,
          });

          const recordLabel = recordHit
            ? recordHit.kind === 'timer'
              ? `${formatMinutesSeconds(recordHit.value)} (ancien : ${formatMinutesSeconds(recordHit.previousBest)})`
              : `+${recordHit.value} ${recordHit.unit} (ancien : +${recordHit.previousBest})`
            : undefined;

          if (willAutoComplete) {
            // La clôture automatique + VictoryCelebration prennent le relais sans doublon
          } else if (isSessionNowDone) {
            triggerCelebration(
              'session',
              'Session complétée à 100 % !',
              recordLabel
                ? `Tous les défis validés + record ${recordLabel}`
                : 'Bravo à toute l’équipe !',
            );
          } else if (recordHit && isChallengeNowDone) {
            triggerCelebration(
              'record',
              'Défi validé + Record perso !',
              `${updatedChallenge.title} · ${recordLabel}`,
            );
          } else if (recordHit) {
            triggerCelebration(
              'record',
              'Nouveau record personnel !',
              `${updatedChallenge.title} · ${recordLabel}`,
            );
          } else if (isChallengeNowDone) {
            triggerCelebration('challenge', 'Défi complété à 100 % !', updatedChallenge.title);
          }
        }
      } catch (err) {
        if (!hasBinaryPhoto && optimisticId && isLikelyNetworkError(err)) {
          const queuedItem = enqueueOfflineAction({
            type: 'add_log',
            sessionId: currentBundle.session.id,
            challengeId: params.challenge.id,
            userId: profile.id,
            deltaValue: params.deltaValue,
            slotIndex: params.slotIndex ?? null,
            note: params.note ?? null,
          });
          optimisticToQueueIdRef.current.set(optimisticId, queuedItem.id);
          showToast('Enregistré hors ligne — synchronisation auto au retour du réseau');
          return;
        }

        // Rollback propre du cache en cas d'erreur métier non-réseau
        if (optimisticId) {
          cancelledOptimisticIdsRef.current.delete(optimisticId);
          queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              logs: prev.logs.filter((l) => l.id !== optimisticId),
            };
          });
        }

        showToast(getErrorMessage(err, 'Impossible d’enregistrer cette progression.'));
        if (hasBinaryPhoto) {
          throw err;
        }
      }
    },
    [
      bundle,
      profile,
      sessionId,
      queryClient,
      showToast,
      invalidateSessionLists,
      refreshBundle,
      historicalBundles,
      triggerCelebration,
    ],
  );

  const handleUndo = useCallback(
    async (log: ProgressLog) => {
      if (!sessionId) return;
      dismissToast();

      const deletedAt = new Date().toISOString();
      queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          logs: prev.logs.map((entry) =>
            entry.id === log.id ? { ...entry, deleted_at: deletedAt } : entry,
          ),
        };
      });

      if (isOptimisticLogId(log.id)) {
        const queuedId = optimisticToQueueIdRef.current.get(log.id);
        if (queuedId) {
          optimisticToQueueIdRef.current.delete(log.id);
          removeOfflineAction(queuedId);
        } else {
          cancelledOptimisticIdsRef.current.add(log.id);
        }
        return;
      }

      try {
        await dataService.undoProgressLog(log.id);
        invalidateSessionLists();
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          enqueueOfflineAction({
            type: 'undo_log',
            sessionId,
            logId: log.id,
          });
          showToast('Annulation enregistrée hors ligne — synchronisation auto au retour du réseau');
          return;
        }

        // Rollback en cas d'erreur métier
        queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            logs: prev.logs.map((entry) =>
              entry.id === log.id ? { ...entry, deleted_at: log.deleted_at } : entry,
            ),
          };
        });
        showToast(getErrorMessage(err, 'Impossible d’annuler cette entrée.'));
      }
    },
    [sessionId, dismissToast, queryClient, invalidateSessionLists, showToast],
  );

  const handleToggleReaction = useCallback(
    async (logId: string, emoji: ReactionEmoji) => {
      if (!bundle || !profile || !sessionId) return;

      const currentBundle =
        queryClient.getQueryData<SessionBundle | null>(['sessionBundle', sessionId]) ?? bundle;
      const existingReaction =
        (currentBundle.reactions ?? []).find(
          (r) => r.log_id === logId && r.user_id === profile.id && r.emoji === emoji,
        ) ?? null;

      const optimisticReaction: ProgressLogReaction | null = existingReaction
        ? null
        : {
            id: `optimistic-reaction-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            session_id: sessionId,
            log_id: logId,
            user_id: profile.id,
            emoji,
            created_at: new Date().toISOString(),
          };

      queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
        if (!prev) return prev;
        const currentReactions = prev.reactions ?? [];
        const nextReactions = existingReaction
          ? currentReactions.filter((r) => r.id !== existingReaction.id)
          : [...currentReactions, optimisticReaction!];
        return { ...prev, reactions: nextReactions };
      });

      if (isOptimisticLogId(logId)) {
        return;
      }

      try {
        await dataService.toggleLogReaction({
          sessionId,
          logId,
          userId: profile.id,
          emoji,
        });
        void queryClient.invalidateQueries({ queryKey: ['sessionBundle', sessionId] });
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          enqueueOfflineAction({
            type: 'toggle_reaction',
            sessionId,
            logId,
            userId: profile.id,
            emoji,
          });
          showToast('Réaction enregistrée hors ligne — synchronisation auto au retour du réseau');
          return;
        }

        // Rollback en cas d'erreur métier
        queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
          if (!prev) return prev;
          const currentReactions = prev.reactions ?? [];
          const nextReactions = existingReaction
            ? currentReactions.some((r) => r.id === existingReaction.id)
              ? currentReactions
              : [...currentReactions, existingReaction]
            : currentReactions.filter((r) => r.id !== optimisticReaction?.id);
          return { ...prev, reactions: nextReactions };
        });
        showToast(getErrorMessage(err, 'Impossible de mettre à jour la réaction.'));
      }
    },
    [bundle, profile, sessionId, queryClient, showToast],
  );

  // ======================== GESTION SESSION & DÉFIS ========================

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
    [bundle, invalidateSessionLists, refreshBundle],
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
    [bundle, editingChallenge, showToast, invalidateSessionLists, refreshBundle],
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

  // ======================== VALEURS DÉRIVÉES ========================

  const challengeCompletionMap = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!bundle || !profile) return map;
    for (const ch of bundle.challenges) {
      map.set(ch.id, computeChallengeRatioForViewer(bundle, ch, profile.id) >= 1);
    }
    return map;
  }, [bundle, profile]);

  const activeLogs = useMemo(() => {
    if (!bundle) return [];
    return getActiveLogs(bundle.logs).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }, [bundle]);

  const photoLogs = useMemo(
    () => activeLogs.filter((l) => Boolean(l.photo_url || l.photo_path)),
    [activeLogs],
  );

  const standings = useMemo(() => (bundle ? computeStandings(bundle) : null), [bundle]);

  const derived = useMemo(() => {
    if (!bundle || !profile || !standings) return null;
    const { session, challenges } = bundle;
    const isHost = session.host_id === profile.id;
    const isWaiting = session.status === 'waiting';
    const isCompleted = session.status === 'completed';
    const canLogProgress = canLogProgressForSession(session);
    const elapsed = getSessionElapsedSeconds(session, nowMs);
    const remaining = getSessionRemainingSeconds(session, nowMs);
    const isTimeUp = session.status === 'active' && remaining === 0;
    const timePct = Math.min(
      100,
      Math.round((elapsed / Math.max(1, session.duration_seconds)) * 100),
    );
    const globalPace = computeSessionGlobalPace(session, standings.overallCompletionPct, nowMs);

    const photoCountdown =
      session.status === 'active' || session.status === 'paused'
        ? (challenges
            .map((c) => getNextPhotoSlotCountdown(session, c, activeLogs, nowMs))
            .find((item) => item !== null && !item.allSlotsFilled) ?? null)
        : null;

    const missingPhotoReminder =
      session.status === 'active'
        ? (challenges
            .filter((c) => c.type === 'photo_periodic')
            .map((c) => {
              const slot = getCurrentPhotoSlot(session, c, nowMs);
              const hasSlot = activeLogs.some(
                (l) => l.challenge_id === c.id && l.slot_index === slot,
              );
              return hasSlot ? null : { challenge: c, slot };
            })
            .find(Boolean) ?? null)
        : null;

    return {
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
    };
  }, [bundle, profile, standings, activeLogs, nowMs]);

  const resetFilters = useCallback(() => {
    setFilterScope('all');
    setFilterCategory('all');
    setShowCompleted(false);
    setSearchQuery('');
  }, []);

  const focusChallengeByTitle = useCallback(
    (challengeTitle: string, challengeId?: string) => {
      setActiveTab('challenges');
      setFilterScope('all');
      setFilterCategory('all');
      const targetId =
        challengeId ?? bundle?.challenges.find((c) => c.title === challengeTitle)?.id;
      if (targetId && challengeCompletionMap.get(targetId)) {
        setShowCompleted(true);
      }
      setSearchQuery(challengeTitle);
    },
    [bundle, challengeCompletionMap],
  );

  const handleToggleManageMode = useCallback(() => {
    setManageMode((prev) => {
      const next = !prev;
      if (next && bundle?.session.status !== 'waiting') {
        setActiveTab('challenges');
      }
      return next;
    });
  }, [bundle]);

  const challengeFilters = useMemo(() => {
    const challenges = bundle?.challenges ?? [];
    const isCompleted = bundle?.session.status === 'completed';
    const completedCount = challenges.filter((c) => challengeCompletionMap.get(c.id)).length;
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const hideCompletedByDefault = !isCompleted && !showCompleted;

    const categoryCounts: Record<'sport' | 'gaming' | 'fun' | 'other', number> = {
      sport: 0,
      gaming: 0,
      fun: 0,
      other: 0,
    };
    for (const ch of challenges) {
      categoryCounts[ch.category] += 1;
    }

    const visibleCategoryChips = (
      [
        { key: 'all' as const, label: 'Tout', count: challenges.length },
        { key: 'sport' as const, label: 'Sport', count: categoryCounts.sport },
        { key: 'gaming' as const, label: 'Gaming', count: categoryCounts.gaming },
        { key: 'fun' as const, label: 'Fun', count: categoryCounts.fun },
        { key: 'other' as const, label: 'Autre', count: categoryCounts.other },
      ] as const
    ).filter((cat) => cat.key === 'all' || cat.count > 0 || filterCategory === cat.key);

    const filteredChallenges = manageMode
      ? challenges
      : challenges.filter((c) => {
          if (filterScope !== 'all' && c.scope !== filterScope) return false;
          if (filterCategory !== 'all' && c.category !== filterCategory) return false;
          if (hideCompletedByDefault && challengeCompletionMap.get(c.id)) return false;
          if (normalizedQuery) {
            const hay = `${c.title} ${c.unit} ${c.category}`.toLowerCase();
            if (!hay.includes(normalizedQuery)) return false;
          }
          return true;
        });

    const { active: activeFilteredChallenges, completed: completedFilteredChallenges } = manageMode
      ? { active: filteredChallenges, completed: [] as Challenge[] }
      : sortChallengesByCompletion(filteredChallenges, challengeCompletionMap);

    const hasActiveFilters =
      filterScope !== 'all' ||
      filterCategory !== 'all' ||
      (!isCompleted && showCompleted) ||
      normalizedQuery.length > 0;

    const hiddenOnlyBecauseCompleted =
      !manageMode &&
      hideCompletedByDefault &&
      challenges.length > 0 &&
      filteredChallenges.length === 0 &&
      completedCount > 0 &&
      challenges.some((c) => {
        if (filterScope !== 'all' && c.scope !== filterScope) return false;
        if (filterCategory !== 'all' && c.category !== filterCategory) return false;
        if (normalizedQuery) {
          const hay = `${c.title} ${c.unit} ${c.category}`.toLowerCase();
          if (!hay.includes(normalizedQuery)) return false;
        }
        return Boolean(challengeCompletionMap.get(c.id));
      });

    return {
      completedCount,
      visibleCategoryChips,
      filteredChallenges,
      activeFilteredChallenges,
      completedFilteredChallenges,
      hasActiveFilters,
      hiddenOnlyBecauseCompleted,
    };
  }, [bundle, challengeCompletionMap, manageMode, filterScope, filterCategory, showCompleted, searchQuery]);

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
