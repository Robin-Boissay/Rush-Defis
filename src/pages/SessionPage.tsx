import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BellOff,
  BellRing,
  Camera,
  CheckCircle2,
  Flag,
  Lock,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Swords,
  Trash2,
  TrendingUp,
  Trophy,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type {
  Challenge,
  CreateChallengeDraft,
  ProgressLog,
  ReactionEmoji,
  SessionBundle,
} from '../types';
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
import {
  formatChallengeValue,
  formatClock,
  formatHumanDuration,
  formatMinutesSeconds,
} from '../lib/format';
import { parseInviteCode } from '../lib/inviteCode';
import type { CompressedImage } from '../lib/imageCompression';
import {
  getNotificationPermission,
  isNotificationSupported,
  isVibrationSupported,
  loadAlertPreferences,
  playCelebrationAlert,
  playCountdownFinishedAlert,
  playPhotoSlotAlert,
  requestNotificationPermission,
  saveAlertPreferences,
  sendPwaNotification,
  type AlertPreferences,
} from '../lib/alerts';
import { clearSessionStopwatches, hasAnyRunningStopwatch } from '../lib/stopwatch';
import { useWakeLock } from '../lib/wakeLock';
import { sortPhotosChronologically } from '../lib/photoTimeline';
import { ActivityFeedTab } from '../components/ActivityFeedTab';
import { ChallengeCard } from '../components/ChallengeCard';
import { ChallengeFormModal } from '../components/ChallengeFormModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { CelebrationOverlay, type CelebrationEvent } from '../components/CelebrationOverlay';
import { InviteModal } from '../components/InviteModal';
import { LastPhotoPromptModal } from '../components/LastPhotoPromptModal';
import { LeaderboardTab } from '../components/LeaderboardTab';
import { PhotoGalleryTab } from '../components/PhotoGalleryTab';
import { PhotoLightboxModal } from '../components/PhotoLightboxModal';
import { SessionLobby } from '../components/SessionLobby';
import { SessionSettingsModal } from '../components/SessionSettingsModal';
import { SessionTemplateBookmarkButton } from '../components/SessionTemplateActions';
import { VictoryCelebration } from '../components/VictoryCelebration';

const SessionRecapCharts = lazy(() =>
  import('../components/SessionRecapCharts').then((m) => ({
    default: m.SessionRecapCharts,
  })),
);

type TabKey = 'challenges' | 'leaderboard' | 'feed' | 'photos' | 'recap';
type CategoryFilter = 'all' | 'sport' | 'gaming' | 'fun' | 'other';

export function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [bundle, setBundle] = useState<SessionBundle | null>(null);
  const [historicalBundles, setHistoricalBundles] = useState<SessionBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('challenges');

  // Filtres & recherche défis
  const [filterScope, setFilterScope] = useState<'all' | 'collective' | 'individual'>('all');
  const [filterCategory, setFilterCategory] = useState<CategoryFilter>('all');
  const [showCompleted, setShowCompleted] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Gestion des défis (création/modification/réorganisation)
  const [manageMode, setManageMode] = useState(false);
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [editingChallenge, setEditingChallenge] = useState<Challenge | null>(null);

  // Horloge live & alertes
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(() => loadAlertPreferences());
  const [alertsPanelOpen, setAlertsPanelOpen] = useState(false);
  const [hostMenuOpen, setHostMenuOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());
  const [countdownDismissed, setCountdownDismissed] = useState(false);
  const [anyStopwatchRunning, setAnyStopwatchRunning] = useState(() =>
    id ? hasAnyRunningStopwatch(id) : false,
  );

  // Modales, célébrations & toasts
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxLog, setLightboxLog] = useState<ProgressLog | null>(null);
  const [lightboxAutoplay, setLightboxAutoplay] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant: 'danger' | 'primary';
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [toast, setToast] = useState<{ text: string; log?: ProgressLog } | null>(null);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [addedFriendIds, setAddedFriendIds] = useState<Set<string>>(new Set());
  const [victoryModalOpen, setVictoryModalOpen] = useState(false);

  const lastSeenPhotoSlotsRef = useRef<Map<string, number>>(new Map());
  const countdownAlertedRef = useRef(false);
  const celebrationIdRef = useRef(0);
  const recapSectionRef = useRef<HTMLDivElement | null>(null);
  const hostMenuRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const currentSessionIdRef = useRef<string | undefined>(id);
  const alertPrefsRef = useRef<AlertPreferences>(alertPrefs);
  const observedActiveSessionIdsRef = useRef<Set<string>>(new Set());
  const autoCompletingSessionIdsRef = useRef<Set<string>>(new Set());
  const celebratedSessionIdsRef = useRef<Set<string>>(new Set());

  // Maintenir l'écran allumé tant qu'un chrono tourne dans cette session (même en changeant d'onglet)
  useWakeLock(anyStopwatchRunning);

  useEffect(() => {
    if (!hostMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (hostMenuRef.current && !hostMenuRef.current.contains(event.target as Node)) {
        setHostMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHostMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [hostMenuOpen]);

  const loadBundle = useCallback(async (): Promise<SessionBundle | null> => {
    if (!id) return null;
    const data = await dataService.getSessionBundle(id);
    setBundle(data);
    setLoading(false);
    if (data?.session.status === 'completed') {
      setActiveTab((prev) => (prev === 'challenges' ? 'recap' : prev));
    }
    return data;
  }, [id]);

  useEffect(() => {
    void loadBundle();
  }, [loadBundle]);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    dataService
      .listMySessions(profile.id)
      .then((list) => {
        if (active) setHistoricalBundles(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile]);

  useEffect(() => {
    if (!id) return;
    return dataService.subscribeSession(id, () => {
      void loadBundle();
    });
  }, [id, loadBundle]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!id) return;
    const syncStopwatchStatus = () => {
      setAnyStopwatchRunning(hasAnyRunningStopwatch(id));
    };
    syncStopwatchStatus();
    window.addEventListener('rush-defis-stopwatch-update', syncStopwatchStatus);
    return () => window.removeEventListener('rush-defis-stopwatch-update', syncStopwatchStatus);
  }, [id]);

  const showToast = useCallback((text: string, log?: ProgressLog) => {
    setToast({ text, log });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5500);
  }, []);

  const triggerCelebration = useCallback(
    (kind: CelebrationEvent['kind'], title: string, subtitle?: string) => {
      celebrationIdRef.current += 1;
      setCelebration({ id: celebrationIdRef.current, kind, title, subtitle });
      playCelebrationAlert(kind === 'session', alertPrefs);
    },
    [alertPrefs],
  );

  // Alertes automatiques : nouveau créneau photo horaire & fin du compte à rebours global
  useEffect(() => {
    if (!bundle || bundle.session.status !== 'active') return;
    const { session, challenges, logs } = bundle;
    const activeLogsList = getActiveLogs(logs);

    // 1. Créneaux photo périodiques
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

    // 2. Fin du compte à rebours global (remaining === 0)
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

  const updateAlertPrefs = (patch: Partial<AlertPreferences>) => {
    const next = { ...alertPrefs, ...patch };
    setAlertPrefs(next);
    saveAlertPreferences(next);
  };

  const handleToggleNotifications = async () => {
    if (!isNotificationSupported()) {
      showToast('Notifications PWA non supportées par ce navigateur.');
      return;
    }
    if (alertPrefs.notificationsEnabled) {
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
  };

  const dismissCelebration = useCallback(() => {
    setCelebration(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    alertPrefsRef.current = alertPrefs;
  }, [alertPrefs]);

  useEffect(() => {
    currentSessionIdRef.current = id;
    setVictoryModalOpen(false);
    setFiltersOpen(false);
    setShowCompleted(false);
  }, [id]);

  const finalizeAutoCompleteSession = useCallback(
    async (sessionId: string) => {
      if (autoCompletingSessionIdsRef.current.has(sessionId)) return;
      autoCompletingSessionIdsRef.current.add(sessionId);

      try {
        const { session: completedSession } = await dataService.autoCompleteSession(sessionId);
        if (!mountedRef.current || currentSessionIdRef.current !== sessionId) return;

        clearSessionStopwatches(sessionId);
        setManageMode(false);
        setToast(null);
        setCelebration(null);
        setBundle((prev) =>
          prev && prev.session.id === sessionId ? { ...prev, session: completedSession } : prev,
        );
        setActiveTab('recap');

        if (!celebratedSessionIdsRef.current.has(sessionId)) {
          celebratedSessionIdsRef.current.add(sessionId);
          setVictoryModalOpen(true);
          playCelebrationAlert(true, alertPrefsRef.current);
        }

        await loadBundle();
      } catch (err) {
        autoCompletingSessionIdsRef.current.delete(sessionId);
        throw err;
      }
    },
    [loadBundle],
  );

  // Clôture automatique à 100 % et célébration de victoire (synchro Realtime + anti double-déclenchement)
  useEffect(() => {
    if (!bundle) return;
    const sessionId = bundle.session.id;
    const status = bundle.session.status;
    const fullyCompleted = isSessionFullyCompleted(bundle);

    // Mémoriser uniquement les sessions observées actives (ne jamais rejouer depuis /history ou refresh)
    if (status === 'active') {
      observedActiveSessionIdsRef.current.add(sessionId);
    }

    // 1. Session active atteignant 100 % :
    //    - Si un créneau photo périodique reste libre, proposer d'abord la dernière photo via LastPhotoPromptModal
    //    - Sinon, clôture automatique immédiate + modale de victoire
    if (status === 'active' && fullyCompleted) {
      const pendingLastPhoto = getPendingLastPhotoOpportunity(bundle, Date.now());
      if (pendingLastPhoto) return;

      void finalizeAutoCompleteSession(sessionId).catch(() => {});
      return;
    }

    // 2. Realtime pour les autres participants : transition active -> completed à 100 % pendant la consultation
    if (
      status === 'completed' &&
      fullyCompleted &&
      observedActiveSessionIdsRef.current.has(sessionId) &&
      !celebratedSessionIdsRef.current.has(sessionId)
    ) {
      celebratedSessionIdsRef.current.add(sessionId);
      clearSessionStopwatches(sessionId);
      setManageMode(false);
      setToast(null);
      setCelebration(null);
      setActiveTab('recap');
      setVictoryModalOpen(true);
      playCelebrationAlert(true, alertPrefsRef.current);
    }
  }, [bundle, finalizeAutoCompleteSession]);

  const isActiveAndFullyCompleted = useMemo(
    () => Boolean(bundle && bundle.session.status === 'active' && isSessionFullyCompleted(bundle)),
    [bundle],
  );

  const lastPhotoOpportunity = useMemo(() => {
    if (!bundle || !isActiveAndFullyCompleted) return null;
    return getPendingLastPhotoOpportunity(bundle, nowMs);
  }, [bundle, isActiveAndFullyCompleted, nowMs]);

  const handleTakeLastPhotoAndComplete = useCallback(
    async (params: { compressedPhoto: CompressedImage; note: string }) => {
      if (!bundle || !profile || !lastPhotoOpportunity) return;
      const sessionId = bundle.session.id;
      const trimmedNote = params.note.trim();

      try {
        await dataService.addProgressLog({
          sessionId,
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
        const latest = await loadBundle();
        if (latest?.session.status === 'completed') {
          return;
        }
        throw err;
      }

      await finalizeAutoCompleteSession(sessionId);
    },
    [bundle, profile, lastPhotoOpportunity, loadBundle, finalizeAutoCompleteSession],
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
    window.requestAnimationFrame(() => {
      recapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const challengeCompletionMap = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!bundle || !profile) return map;
    for (const ch of bundle.challenges) {
      map.set(ch.id, computeChallengeRatioForViewer(bundle, ch, profile.id) >= 1);
    }
    return map;
  }, [bundle, profile]);

  if (loading) {
    return (
      <div className="rounded-xl border border-hairline bg-surface p-10 text-center text-sm text-ink-secondary">
        Chargement de la session...
      </div>
    );
  }

  if (!bundle || !profile) {
    return (
      <div className="rounded-xl border border-hairline bg-surface p-10 text-center">
        <p className="text-sm text-ink-secondary">Session introuvable ou accès refusé.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 rounded-lg bg-ink px-4 py-2 font-display text-xs font-bold text-canvas hover:bg-white cursor-pointer"
        >
          Retour à l’accueil
        </button>
      </div>
    );
  }

  const { session, participants, challenges, logs } = bundle;
  const isHost = session.host_id === profile.id;
  const isWaiting = session.status === 'waiting';
  const isCompleted = session.status === 'completed';
  const canLogProgress = canLogProgressForSession(session);
  const elapsed = getSessionElapsedSeconds(session, nowMs);
  const remaining = getSessionRemainingSeconds(session, nowMs);
  const isTimeUp = session.status === 'active' && remaining === 0;
  const timePct = Math.min(100, Math.round((elapsed / Math.max(1, session.duration_seconds)) * 100));
  const standings = computeStandings(bundle);
  const globalPace = computeSessionGlobalPace(session, standings.overallCompletionPct, nowMs);
  const activeLogs = getActiveLogs(logs).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
  const photoLogs = activeLogs.filter((l) => Boolean(l.photo_url || l.photo_path));

  // Prochain créneau photo (compte à rebours)
  const photoCountdown =
    session.status === 'active' || session.status === 'paused'
      ? challenges
          .map((c) => getNextPhotoSlotCountdown(session, c, activeLogs, nowMs))
          .find((item) => item !== null && !item.allSlotsFilled) ?? null
      : null;

  // Rappel photo horaire
  const missingPhotoReminder =
    session.status === 'active'
      ? challenges
          .filter((c) => c.type === 'photo_periodic')
          .map((c) => {
            const slot = getCurrentPhotoSlot(session, c, nowMs);
            const hasSlot = activeLogs.some(
              (l) => l.challenge_id === c.id && l.slot_index === slot,
            );
            return hasSlot ? null : { challenge: c, slot };
          })
          .find(Boolean)
      : null;

  const handleLog = async (params: {
    challenge: Challenge;
    deltaValue: number;
    slotIndex?: number | null;
    note?: string | null;
    compressedPhoto?: CompressedImage | null;
  }) => {
    if (!canLogProgress) {
      showToast('Lance la session avant de remplir les défis !');
      return;
    }
    const wasChallengeDone = computeChallengeRatioForViewer(bundle, params.challenge, profile.id) >= 1;
    const wasSessionDone = isSessionFullyCompleted(bundle);

    const created = await dataService.addProgressLog({
      sessionId: session.id,
      challengeId: params.challenge.id,
      userId: profile.id,
      deltaValue: params.deltaValue,
      slotIndex: params.slotIndex,
      note: params.note,
      compressedPhoto: params.compressedPhoto,
    });

    const refreshed = await loadBundle();
    const willAutoComplete =
      Boolean(refreshed) &&
      refreshed!.session.status === 'active' &&
      isSessionFullyCompleted(refreshed!);

    const label =
      params.challenge.type === 'boolean'
        ? `${params.challenge.title} validé !`
        : params.challenge.type === 'photo_periodic'
          ? `Photo H${params.slotIndex || 1} ajoutée !`
          : `+${formatChallengeValue(params.challenge.type, params.deltaValue, params.challenge.unit)} sur ${params.challenge.title}`;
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
      setHistoricalBundles(mergedBundles);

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
          recordLabel ? `Tous les défis validés + record ${recordLabel}` : 'Bravo à toute l’équipe !',
        );
      } else if (recordHit && isChallengeNowDone) {
        triggerCelebration(
          'record',
          `Défi validé + Record perso !`,
          `${updatedChallenge.title} · ${recordLabel}`,
        );
      } else if (recordHit) {
        triggerCelebration(
          'record',
          `Nouveau record personnel !`,
          `${updatedChallenge.title} · ${recordLabel}`,
        );
      } else if (isChallengeNowDone) {
        triggerCelebration('challenge', 'Défi complété à 100 % !', updatedChallenge.title);
      }
    }
  };

  const handleUndo = async (log: ProgressLog) => {
    await dataService.undoProgressLog(log.id);
    setToast(null);
    await loadBundle();
  };

  const handleStatusChange = async (action: 'start' | 'pause' | 'resume' | 'complete') => {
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
          await loadBundle();
          setActiveTab('recap');
        },
      });
      return;
    }
    await dataService.updateSessionStatus(session, action);
    await loadBundle();
  };

  const handleSaveChallengeModal = async (draft: CreateChallengeDraft) => {
    if (editingChallenge) {
      await dataService.updateChallenge(editingChallenge.id, draft);
      showToast(`Défi « ${draft.title} » mis à jour !`);
    } else {
      await dataService.addChallengeToSession(session.id, draft, challenges.length);
      showToast(`Défi « ${draft.title} » ajouté !`);
    }
    setEditingChallenge(null);
    await loadBundle();
  };

  const handleDeleteChallenge = (challenge: Challenge) => {
    const chLogsCount = activeLogs.filter((l) => l.challenge_id === challenge.id).length;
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
        await loadBundle();
      },
    });
  };

  const handleMoveChallenge = async (challenge: Challenge, direction: -1 | 1) => {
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
    await loadBundle();
  };

  const handleDeleteSession = () => {
    setConfirmDialog({
      title: 'Supprimer la session ?',
      description: 'Supprimer définitivement cette session et toutes ses données ?',
      confirmLabel: 'Supprimer',
      variant: 'danger',
      onConfirm: async () => {
        clearSessionStopwatches(session.id);
        await dataService.deleteSession(session.id);
        navigate('/');
      },
    });
  };

  const handleAddFriendFromSession = async (targetUserId: string) => {
    await dataService.sendFriendRequestById(profile.id, targetUserId);
    setAddedFriendIds((prev) => new Set(prev).add(targetUserId));
    showToast('Demande d’ami envoyée !');
  };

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

  const resetFilters = () => {
    setFilterScope('all');
    setFilterCategory('all');
    setShowCompleted(false);
    setSearchQuery('');
  };

  const handleToggleReaction = async (logId: string, emoji: ReactionEmoji) => {
    await dataService.toggleLogReaction({
      sessionId: session.id,
      logId,
      userId: profile.id,
      emoji,
    });
    await loadBundle();
  };

  const utilityControls = (
    <div className="flex items-center gap-1.5 shrink-0">
      {!isCompleted && !isWaiting && (
        <button
          type="button"
          onClick={() => {
            setHostMenuOpen(false);
            setAlertsPanelOpen((v) => !v);
          }}
          aria-expanded={alertsPanelOpen}
          aria-label="Réglages d’alertes (sons, vibrations, notifications)"
          title="Réglages d’alertes"
          className={`relative inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
            alertsPanelOpen
              ? 'border-hairline-strong bg-surface-elevated text-ink'
              : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
          }`}
        >
          {alertPrefs.soundEnabled || alertPrefs.vibrationEnabled ? (
            <Bell className="h-4 w-4" />
          ) : (
            <BellOff className="h-4 w-4" />
          )}
          {(alertPrefs.soundEnabled || alertPrefs.vibrationEnabled) && !alertsPanelOpen && (
            <span
              aria-hidden="true"
              className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-sage"
            />
          )}
        </button>
      )}

      <button
        type="button"
        onClick={() => setInviteOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-2.5 sm:px-3 font-mono-num text-xs font-semibold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
      >
        <Share2 className="h-3.5 w-3.5 text-ink-secondary" />
        <span>{parseInviteCode(session.invite_code) || session.invite_code}</span>
      </button>

      {isHost && !isWaiting && (
        <SessionTemplateBookmarkButton
          session={session}
          onTemplateChange={() => void loadBundle()}
          onNotify={showToast}
        />
      )}

      {isHost && (
        <div ref={hostMenuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setAlertsPanelOpen(false);
              setHostMenuOpen((v) => !v);
            }}
            aria-expanded={hostMenuOpen}
            aria-haspopup="menu"
            aria-label="Actions de la session"
            title="Actions de la session (gérer, pause, terminer, paramètres)"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              hostMenuOpen || manageMode
                ? 'border-hairline-strong bg-surface-elevated text-ink'
                : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {hostMenuOpen && (
            <div
              role="menu"
              aria-label="Actions de l’hôte"
              className="animate-home-enter absolute right-0 top-full z-30 mt-1.5 w-56 rounded-xl border border-hairline-strong bg-surface-elevated p-1.5 shadow-2xl"
            >
              {!isCompleted && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    setManageMode((prev) => {
                      const next = !prev;
                      if (next && !isWaiting) {
                        setActiveTab('challenges');
                      }
                      return next;
                    });
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-surface-hover cursor-pointer ${
                    manageMode ? 'text-steel' : 'text-ink'
                  }`}
                >
                  <SlidersHorizontal
                    className={`h-3.5 w-3.5 ${manageMode ? 'text-steel' : 'text-ink-secondary'}`}
                  />
                  {manageMode ? 'Quitter le mode gestion' : 'Gérer les défis'}
                </button>
              )}

              {!isCompleted && !isWaiting && session.status === 'active' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    void handleStatusChange('pause');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <Pause className="h-3.5 w-3.5 text-ink-secondary" />
                  Mettre en pause
                </button>
              )}

              {!isCompleted && !isWaiting && session.status === 'paused' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    void handleStatusChange('resume');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 text-sage fill-current" />
                  Reprendre le chrono
                </button>
              )}

              {!isCompleted && !isWaiting && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    void handleStatusChange('complete');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5 text-ink-secondary" />
                  Terminer la session
                </button>
              )}

              {!isCompleted && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setHostMenuOpen(false);
                    setSettingsOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-ink transition-colors hover:bg-surface-hover cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5 text-ink-secondary" />
                  Paramètres (titre, durée)
                </button>
              )}

              <div className="my-1 h-px bg-hairline" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setHostMenuOpen(false);
                  void handleDeleteSession();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-coral transition-colors hover:bg-coral-soft cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Supprimer la session
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <CelebrationOverlay event={celebration} onDismiss={dismissCelebration} />
      {lastPhotoOpportunity && !victoryModalOpen && (
        <LastPhotoPromptModal
          key={lastPhotoOpportunity.challenge.id}
          open
          opportunity={lastPhotoOpportunity}
          onTakeLastPhoto={handleTakeLastPhotoAndComplete}
          onCompleteNow={handleCompleteNowFromPhotoPrompt}
        />
      )}
      {victorySummary && (
        <VictoryCelebration
          open={victoryModalOpen}
          bundle={bundle}
          summary={victorySummary}
          onViewRecap={handleViewVictoryRecap}
          onClose={handleCloseVictoryModal}
        />
      )}

      {/* Hero: Salle d'attente unifiée en statut waiting, sinon Hero Chrono Suisse ouvert */}
      {isWaiting ? (
        <div className="space-y-3">
          <div className="flex items-center justify-end">{utilityControls}</div>
          <SessionLobby
            session={session}
            participants={participants}
            challengesCount={challenges.length}
            currentUserId={profile.id}
            isHost={isHost}
            onRefresh={async () => {
              await loadBundle();
            }}
            onStartSession={() => handleStatusChange('start')}
            onNotify={(msg) => showToast(msg)}
          />
        </div>
      ) : (
        <section className="space-y-3.5 border-b border-hairline pb-4">
          {/* Ligne compacte : statut à gauche, utilitaires discrets à droite */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em]">
              <span
                className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
                  session.status === 'active'
                    ? 'text-ink-secondary'
                    : session.status === 'paused'
                      ? 'text-ink-muted'
                      : 'text-sage'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    session.status === 'active'
                      ? 'bg-sage'
                      : session.status === 'paused'
                        ? 'bg-ink-muted'
                        : 'bg-sage'
                  }`}
                />
                {session.status === 'active'
                  ? 'En direct'
                  : session.status === 'paused'
                    ? 'En pause'
                    : 'Terminée'}
              </span>

              <span className="hidden sm:inline text-ink-muted" aria-hidden="true">
                ·
              </span>

              <span className="inline-flex items-center gap-1 whitespace-nowrap text-ink-muted">
                {session.mode === 'coop' ? (
                  <Users className="h-3 w-3" />
                ) : (
                  <Swords className="h-3 w-3" />
                )}
                {session.mode === 'coop'
                  ? 'Coopératif'
                  : session.mode === 'competitive_teams'
                    ? 'Équipes'
                    : 'Solo'}
              </span>
            </div>

            {utilityControls}
          </div>

          {/* Tiroir d'alertes repliable */}
          {alertsPanelOpen && !isCompleted && (
            <div className="animate-home-enter flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface px-3.5 py-2.5">
              <span className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Alertes de session
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateAlertPrefs({ soundEnabled: !alertPrefs.soundEnabled })}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    alertPrefs.soundEnabled
                      ? 'border-sage/45 bg-sage-soft text-sage'
                      : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                  }`}
                >
                  {alertPrefs.soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  Sons {alertPrefs.soundEnabled ? 'actifs' : 'coupés'}
                </button>

                {isVibrationSupported() && (
                  <button
                    type="button"
                    onClick={() =>
                      updateAlertPrefs({ vibrationEnabled: !alertPrefs.vibrationEnabled })
                    }
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      alertPrefs.vibrationEnabled
                        ? 'border-sage/45 bg-sage-soft text-sage'
                        : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Vibrations
                  </button>
                )}

                {isNotificationSupported() && (
                  <button
                    type="button"
                    onClick={() => void handleToggleNotifications()}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      alertPrefs.notificationsEnabled && notifPermission === 'granted'
                        ? 'border-sage/45 bg-sage-soft text-sage'
                        : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {alertPrefs.notificationsEnabled && notifPermission === 'granted' ? (
                      <Bell className="h-3.5 w-3.5" />
                    ) : (
                      <BellOff className="h-3.5 w-3.5" />
                    )}
                    Notifications PWA
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Titre + Chrono de précision */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 space-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                {session.title}
              </h1>
              {session.description && (
                <p className="max-w-xl text-xs leading-relaxed text-ink-secondary">
                  {session.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3 sm:justify-end shrink-0">
              <div className="sm:text-right">
                <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  {isCompleted ? 'Durée finale' : isTimeUp ? 'Temps écoulé' : 'Temps restant'}
                </p>
                <p
                  className={`mt-0.5 font-mono-num text-4xl sm:text-5xl font-bold tracking-tight leading-none ${
                    isTimeUp ? 'text-copper' : 'text-ink'
                  }`}
                >
                  {formatClock(isCompleted ? elapsed : remaining)}
                </p>
              </div>

              {/* Visible uniquement quand la session est en pause pour reprendre en 1 tap */}
              {isHost && session.status === 'paused' && (
                <button
                  type="button"
                  onClick={() => void handleStatusChange('resume')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-ink px-3.5 font-display text-xs font-bold text-canvas transition-colors hover:bg-white cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Reprendre
                </button>
              )}
            </div>
          </div>

          {/* Jauge unifiée : Avancement global vs Repère de temps écoulé */}
          <div className="space-y-2 pt-0.5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-mono-num font-bold text-sage">
                  {standings.overallCompletionPct}%
                </span>
                <span className="text-ink-secondary">
                  ({standings.completedChallengesCount}/{standings.totalChallengeInstances} défis)
                </span>
                {!isCompleted && (
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      globalPace.status === 'ahead' || globalPace.status === 'completed'
                        ? 'text-sage'
                        : globalPace.status === 'behind'
                          ? 'text-copper'
                          : 'text-ink-secondary'
                    }`}
                  >
                    <TrendingUp className="h-3 w-3" />
                    {globalPace.label}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 font-mono-num text-[11px] text-ink-muted">
                <span>Temps {timePct}%</span>
                {!isCompleted &&
                  photoCountdown &&
                  photoCountdown.currentSlotFilled &&
                  photoCountdown.nextSlot !== null &&
                  photoCountdown.secondsUntilNextSlot !== null && (
                    <span className="inline-flex items-center gap-1 text-ink-secondary">
                      <Camera className="h-3 w-3 text-ink-muted" />
                      H{photoCountdown.nextSlot} dans{' '}
                      {formatHumanDuration(Math.max(60, photoCountdown.secondsUntilNextSlot))}
                    </span>
                  )}
              </div>
            </div>

            <div className="relative h-2 w-full rounded-full bg-surface-elevated">
              <div
                className="h-full rounded-full bg-sage transition-all duration-500"
                style={{ width: `${standings.overallCompletionPct}%` }}
              />
              {!isCompleted && (
                <span
                  title={`Repère temps écoulé : ${timePct}%`}
                  aria-hidden="true"
                  className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-ink"
                  style={{ left: `calc(${timePct}% - 1px)` }}
                />
              )}
            </div>
          </div>
        </section>
      )}

      {/* Alerte fin du compte à rebours global */}
      {isTimeUp && !countdownDismissed && (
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
                onClick={() => void handleStatusChange('complete')}
                className="h-9 rounded-lg bg-ink px-3.5 font-display text-xs font-bold text-canvas hover:bg-white cursor-pointer"
              >
                Clôturer la session
              </button>
            )}
            <button
              type="button"
              onClick={() => setCountdownDismissed(true)}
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
            onClick={() => {
              setActiveTab('challenges');
              setFilterScope('all');
              setFilterCategory('all');
              if (challengeCompletionMap.get(missingPhotoReminder.challenge.id)) {
                setShowCompleted(true);
              }
              setSearchQuery(missingPhotoReminder.challenge.title);
            }}
            className="h-9 rounded-lg bg-ink px-3.5 font-display text-xs font-bold text-canvas hover:bg-white cursor-pointer shrink-0"
          >
            Prendre la photo
          </button>
        </div>
      )}

      {/* Onglets soulignés (remplace la rangée de pilules) */}
      {!isWaiting ? (
        <div
          role="tablist"
          aria-label="Sections de la session"
          className="flex items-center gap-6 overflow-x-auto no-scrollbar border-b border-hairline"
        >
          {[
            { key: 'challenges' as TabKey, label: 'Défis', icon: CheckCircle2, count: challenges.length },
            { key: 'leaderboard' as TabKey, label: 'Équipe', icon: Trophy, count: participants.length },
            { key: 'feed' as TabKey, label: 'Fil Live', icon: Activity, count: activeLogs.length },
            { key: 'photos' as TabKey, label: 'Photos', icon: Camera, count: photoLogs.length },
            { key: 'recap' as TabKey, label: 'Stats', icon: BarChart3 },
          ].map(({ key, label, icon: Icon, count }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(key)}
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

      {/* TAB 1: CHALLENGES (toujours visible en waiting pour préparer/éditer la liste) */}
      {(isWaiting || activeTab === 'challenges') && (
        <div className="space-y-4">
          {/* Barre sticky de recherche & filtres */}
          <div className="sticky top-14 sm:top-16 z-20 py-2.5 bg-canvas/95 backdrop-blur-sm border-b border-hairline space-y-2.5">
            {/* Ligne 1 : Recherche + Filtre + Nouveau défi (hôte) */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  disabled={manageMode}
                  placeholder="Rechercher un défi..."
                  className="h-10 w-full rounded-lg border border-hairline bg-surface pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:border-ink/45 focus:outline-none disabled:opacity-50"
                />
                {searchQuery && !manageMode && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!manageMode && (
                  <button
                    type="button"
                    onClick={() => setFiltersOpen((v) => !v)}
                    aria-expanded={filtersOpen}
                    aria-controls="challenges-filters-panel"
                    className={`relative inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      filtersOpen || hasActiveFilters
                        ? 'border-copper/50 bg-copper-soft text-copper'
                        : 'border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Filtre</span>
                    {hasActiveFilters && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-copper"
                      />
                    )}
                  </button>
                )}

                {isHost && !isCompleted && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChallenge(null);
                      setChallengeModalOpen(true);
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

            {/* Ligne 2 : Panneau de filtres dépliable (replié par défaut) */}
            {!manageMode && filtersOpen && (
              <div
                id="challenges-filters-panel"
                className="animate-home-enter flex items-center gap-1.5 overflow-x-auto no-scrollbar"
              >
                {visibleCategoryChips.map((cat) => {
                  const active = filterCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setFilterCategory(cat.key)}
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
                  const active = filterScope === scopeOpt.key;
                  return (
                    <button
                      key={scopeOpt.key}
                      type="button"
                      onClick={() => setFilterScope(active ? 'all' : scopeOpt.key)}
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
                    onClick={() => setShowCompleted((v) => !v)}
                    aria-pressed={showCompleted}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs whitespace-nowrap transition-colors cursor-pointer ${
                      showCompleted
                        ? 'border border-sage/50 bg-sage-soft text-sage font-semibold'
                        : 'border border-hairline bg-surface text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Terminés</span>
                    <span className="font-mono-num text-[10px] opacity-80">
                      ({completedCount})
                    </span>
                  </button>
                )}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-hairline-strong bg-surface-elevated px-2.5 text-[11px] font-medium text-ink hover:bg-surface-hover whitespace-nowrap cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    Effacer
                  </button>
                )}
              </div>
            )}
          </div>

          {manageMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-steel/35 bg-steel-soft px-3.5 py-2.5 text-xs text-ink">
              <span>
                Mode gestion actif : utilise les flèches pour réorganiser l’ordre, ou modifie / supprime un défi.
              </span>
              <button
                type="button"
                onClick={() => setManageMode(false)}
                className="rounded-md bg-ink px-3 py-1 font-display text-[11px] font-bold text-canvas hover:bg-white cursor-pointer"
              >
                Terminer
              </button>
            </div>
          )}

          {/* Zone de liste */}
          <div className="space-y-3">
            {hasActiveFilters && !manageMode && filteredChallenges.length > 0 && (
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
                {(hiddenOnlyBecauseCompleted || (hasActiveFilters && !manageMode)) && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    {hiddenOnlyBecauseCompleted && (
                      <button
                        type="button"
                        onClick={() => setShowCompleted(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sage/45 bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage hover:bg-sage/20 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Afficher les défis terminés
                      </button>
                    )}
                    {hasActiveFilters && !manageMode && (
                      <button
                        type="button"
                        onClick={resetFilters}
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
                        nowMs={nowMs}
                        disabled={!canLogProgress}
                        manageMode={manageMode}
                        canMoveUp={idx > 0}
                        canMoveDown={idx < activeFilteredChallenges.length - 1}
                        onEdit={(target) => {
                          setEditingChallenge(target);
                          setChallengeModalOpen(true);
                        }}
                        onDelete={(target) => void handleDeleteChallenge(target)}
                        onMoveUp={(target) => void handleMoveChallenge(target, -1)}
                        onMoveDown={(target) => void handleMoveChallenge(target, 1)}
                        onLog={handleLog}
                        onUndo={handleUndo}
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
                          nowMs={nowMs}
                          disabled={!canLogProgress}
                          manageMode={false}
                          onEdit={(target) => {
                            setEditingChallenge(target);
                            setChallengeModalOpen(true);
                          }}
                          onDelete={(target) => void handleDeleteChallenge(target)}
                          onLog={handleLog}
                          onUndo={handleUndo}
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
      {!isWaiting && activeTab === 'leaderboard' && (
        <LeaderboardTab
          session={session}
          participants={standings.participants}
          teams={standings.teams}
          currentUserId={profile.id}
          addedFriendIds={addedFriendIds}
          onAddFriend={handleAddFriendFromSession}
        />
      )}

      {/* TAB 3: LIVE ACTIVITY FEED */}
      {!isWaiting && activeTab === 'feed' && (
        <ActivityFeedTab
          logs={activeLogs}
          reactions={bundle.reactions || []}
          challenges={challenges}
          participants={participants}
          currentUserId={profile.id}
          isHost={isHost}
          canLogProgress={canLogProgress}
          onUndo={handleUndo}
          onToggleReaction={handleToggleReaction}
          onOpenPhoto={(log) => setLightboxLog(log)}
        />
      )}

      {/* TAB 4: PHOTO GALLERY */}
      {!isWaiting && activeTab === 'photos' && (
        <PhotoGalleryTab
          session={session}
          challenges={challenges}
          participants={participants}
          photoLogs={photoLogs}
          nowMs={nowMs}
          canLogProgress={canLogProgress}
          onOpenLightbox={(log, autoplay = false) => {
            setLightboxAutoplay(autoplay);
            setLightboxLog(log);
          }}
          onGoToPhotoChallenge={(challengeTitle) => {
            setActiveTab('challenges');
            setFilterScope('all');
            setFilterCategory('all');
            const target = challenges.find((c) => c.title === challengeTitle);
            if (target && challengeCompletionMap.get(target.id)) {
              setShowCompleted(true);
            }
            setSearchQuery(challengeTitle);
          }}
        />
      )}

      {/* TAB 5: RECAP & CHARTS */}
      {!isWaiting && activeTab === 'recap' && (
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
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 z-40 -translate-x-1/2 flex items-center gap-3 rounded-xl border border-hairline-strong bg-surface-elevated px-4 py-3 shadow-2xl max-w-[calc(100vw-2rem)]">
          <span className="text-xs font-medium text-ink">{toast.text}</span>
          {toast.log && (
            <button
              type="button"
              onClick={() => void handleUndo(toast.log!)}
              className="inline-flex items-center gap-1 rounded-md bg-copper-soft border border-copper/35 px-2.5 py-1 text-xs font-semibold text-copper hover:bg-copper/20 cursor-pointer shrink-0"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Annuler
            </button>
          )}
        </div>
      )}

      {/* Lightbox Photo & Timelapse Modal */}
      <PhotoLightboxModal
        photos={sortPhotosChronologically(photoLogs)}
        currentPhotoId={lightboxLog?.id ?? null}
        autoplay={lightboxAutoplay}
        participants={participants}
        currentUserId={profile.id}
        isHost={isHost}
        canDelete={canLogProgress}
        onSelectPhoto={(log) => setLightboxLog(log)}
        onClose={() => {
          setLightboxAutoplay(false);
          setLightboxLog(null);
        }}
        onDeletePhoto={handleUndo}
      />

      {/* Modale complète de création / modification de défi */}
      {challengeModalOpen && (
        <ChallengeFormModal
          key={editingChallenge?.id ?? 'new'}
          open={challengeModalOpen}
          mode={session.mode}
          sessionDurationSeconds={session.duration_seconds}
          initialChallenge={editingChallenge}
          existingLogsCount={
            editingChallenge
              ? activeLogs.filter((l) => l.challenge_id === editingChallenge.id).length
              : 0
          }
          onClose={() => {
            setChallengeModalOpen(false);
            setEditingChallenge(null);
          }}
          onSubmit={handleSaveChallengeModal}
        />
      )}

      <InviteModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        sessionTitle={session.title}
        inviteCode={session.invite_code}
      />

      {settingsOpen && (
        <SessionSettingsModal
          key={`${session.id}-${session.duration_seconds}-${session.title}`}
          open={settingsOpen}
          session={session}
          onClose={() => setSettingsOpen(false)}
          onSave={async (updates) => {
            await dataService.updateSessionDetails(session, updates);
            showToast('Paramètres de la session mis à jour !');
            await loadBundle();
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title ?? ''}
        description={confirmDialog?.description ?? ''}
        confirmLabel={confirmDialog?.confirmLabel ?? 'Confirmer'}
        variant={confirmDialog?.variant ?? 'primary'}
        loading={confirmLoading}
        onCancel={() => {
          if (!confirmLoading) setConfirmDialog(null);
        }}
        onConfirm={async () => {
          if (!confirmDialog) return;
          setConfirmLoading(true);
          try {
            await confirmDialog.onConfirm();
            setConfirmDialog(null);
          } finally {
            setConfirmLoading(false);
          }
        }}
      />
    </div>
  );
}
