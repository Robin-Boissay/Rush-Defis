import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { dataService } from '../../services/dataService';
import type { Profile, ProgressLog, SessionBundle } from '../../types';
import {
  computeVictorySummary,
  getActiveLogs,
  getCurrentPhotoSlot,
  getPendingLastPhotoOpportunity,
  getSessionRemainingSeconds,
  hasSessionTimeLimit,
  isSessionFullyCompleted,
} from '../../lib/stats';
import type { CompressedImage } from '../../lib/imageCompression';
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
  type AlertPreferences,
} from '../../lib/alerts';
import { clearSessionStopwatches } from '../../lib/stopwatch';
import type { CelebrationEvent } from '../../components/CelebrationOverlay';
import { isOptimisticLogId, type SessionTabKey } from './sessionControllerTypes';

export interface UseSessionAlertsAndVictoryParams {
  sessionId: string | undefined;
  bundle: SessionBundle | null;
  profile: Profile | null;
  nowMs: number;
  mountedRef: RefObject<boolean>;
  currentSessionIdRef: RefObject<string | undefined>;
  queryClient: QueryClient;
  showToast: (text: string, log?: ProgressLog) => void;
  dismissToast: () => void;
  invalidateSessionLists: () => void;
  refreshBundle: () => Promise<SessionBundle | null>;
  setManageMode: (v: boolean) => void;
  setActiveTab: (tab: SessionTabKey) => void;
}

export function useSessionAlertsAndVictory({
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
}: UseSessionAlertsAndVictoryParams) {
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(() => loadAlertPreferences());
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());
  const [countdownDismissed, setCountdownDismissed] = useState(false);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [victoryModalOpen, setVictoryModalOpen] = useState(false);

  const lastSeenPhotoSlotsRef = useRef<Map<string, number>>(new Map());
  const countdownAlertedRef = useRef(false);
  const celebrationIdRef = useRef(0);
  const alertPrefsRef = useRef<AlertPreferences>(alertPrefs);
  const observedActiveSessionIdsRef = useRef<Set<string>>(new Set());
  const autoCompletingSessionIdsRef = useRef<Set<string>>(new Set());
  const celebratedSessionIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    alertPrefsRef.current = alertPrefs;
  }, [alertPrefs]);

  useEffect(() => {
    setVictoryModalOpen(false);
    setCountdownDismissed(false);
    lastSeenPhotoSlotsRef.current.clear();
    countdownAlertedRef.current = false;
  }, [sessionId]);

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

    if (!hasSessionTimeLimit(session)) {
      countdownAlertedRef.current = false;
      return;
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
    [
      mountedRef,
      currentSessionIdRef,
      setManageMode,
      dismissToast,
      queryClient,
      setActiveTab,
      invalidateSessionLists,
    ],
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
  }, [bundle, dismissToast, finalizeAutoCompleteSession, setManageMode, setActiveTab]);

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
          note: trimmedNote || `Dernière photo avant clôture (H${lastPhotoOpportunity.nextSlot})`,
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
  }, [setActiveTab]);

  return {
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
  };
}
