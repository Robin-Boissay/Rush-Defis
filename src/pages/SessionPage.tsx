import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  BellOff,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  EyeOff,
  Flag,
  Lock,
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
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { Challenge, CreateChallengeDraft, ProgressLog, SessionBundle } from '../types';
import {
  canLogProgressForSession,
  computeChallengeRatioForViewer,
  computeSessionGlobalPace,
  computeStandings,
  detectPersonalRecord,
  getActiveLogs,
  getCurrentPhotoSlot,
  getNextPhotoSlotCountdown,
  getParticipantName,
  getSessionElapsedSeconds,
  getSessionRemainingSeconds,
  sortChallengesByCompletion,
} from '../lib/stats';
import {
  formatChallengeValue,
  formatClock,
  formatHumanDuration,
  formatMinutesSeconds,
  formatRelativeTime,
} from '../lib/format';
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
import { Avatar } from '../components/Avatar';
import { ChallengeCard } from '../components/ChallengeCard';
import { ChallengeFormModal } from '../components/ChallengeFormModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { CelebrationOverlay, type CelebrationEvent } from '../components/CelebrationOverlay';
import { InviteModal } from '../components/InviteModal';
import { SessionLobby } from '../components/SessionLobby';
import { SessionRecapCharts } from '../components/SessionRecapCharts';
import { SessionSettingsModal } from '../components/SessionSettingsModal';
import { SessionTemplateBookmarkButton } from '../components/SessionTemplateActions';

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
  const [hideCompleted, setHideCompleted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Gestion des défis (création/modification/réorganisation)
  const [manageMode, setManageMode] = useState(false);
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [editingChallenge, setEditingChallenge] = useState<Challenge | null>(null);

  // Horloge live & alertes
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(() => loadAlertPreferences());
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());
  const [countdownDismissed, setCountdownDismissed] = useState(false);
  const [anyStopwatchRunning, setAnyStopwatchRunning] = useState(() =>
    id ? hasAnyRunningStopwatch(id) : false,
  );

  // Modales, célébrations & toasts
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lightboxLog, setLightboxLog] = useState<ProgressLog | null>(null);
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

  const lastSeenPhotoSlotsRef = useRef<Map<string, number>>(new Map());
  const countdownAlertedRef = useRef(false);
  const celebrationIdRef = useRef(0);

  // Maintenir l'écran allumé tant qu'un chrono tourne dans cette session (même en changeant d'onglet)
  useWakeLock(anyStopwatchRunning);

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
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-10 text-center text-sm text-zinc-400">
        Chargement de la session...
      </div>
    );
  }

  if (!bundle || !profile) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-10 text-center">
        <p className="text-sm text-zinc-300">Session introuvable ou accès refusé.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-4 rounded-xl bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-100 cursor-pointer"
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
    const wasSessionDone =
      standings.totalChallengeInstances > 0 &&
      standings.completedChallengesCount >= standings.totalChallengeInstances;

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
    const label =
      params.challenge.type === 'boolean'
        ? `${params.challenge.title} validé !`
        : params.challenge.type === 'photo_periodic'
          ? `Photo H${params.slotIndex || 1} ajoutée !`
          : `+${formatChallengeValue(params.challenge.type, params.deltaValue, params.challenge.unit)} sur ${params.challenge.title}`;
    showToast(label, created);

    if (refreshed) {
      const updatedChallenge =
        refreshed.challenges.find((c) => c.id === params.challenge.id) || params.challenge;
      const isChallengeNowDone =
        !wasChallengeDone &&
        computeChallengeRatioForViewer(refreshed, updatedChallenge, profile.id) >= 1;

      const nextStandings = computeStandings(refreshed);
      const isSessionNowDone =
        !wasSessionDone &&
        nextStandings.totalChallengeInstances > 0 &&
        nextStandings.completedChallengesCount >= nextStandings.totalChallengeInstances;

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

      if (isSessionNowDone) {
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
        if (hideCompleted && challengeCompletionMap.get(c.id)) return false;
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
    hideCompleted ||
    normalizedQuery.length > 0;

  const resetFilters = () => {
    setFilterScope('all');
    setFilterCategory('all');
    setHideCompleted(false);
    setSearchQuery('');
  };

  const challengeMap = new Map(challenges.map((c) => [c.id, c]));

  return (
    <div className="space-y-5">
      <CelebrationOverlay event={celebration} onDismiss={dismissCelebration} />

      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-100 hover:border-emerald-500/40 cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5 text-emerald-400" />
            Inviter ({session.invite_code})
          </button>
          {isHost && !isCompleted && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
              title="Paramètres de la session (titre, durée)"
              aria-label="Paramètres de la session"
            >
              <Settings className="h-4 w-4" />
            </button>
          )}
          {isHost && (
            <button
              type="button"
              onClick={() => void handleDeleteSession()}
              className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-500 hover:border-rose-500/40 hover:text-rose-400 cursor-pointer"
              title="Supprimer la session"
              aria-label="Supprimer la session"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Hero: Salle d'attente unifiée en statut waiting, sinon Hero Chrono Live */}
      {isWaiting ? (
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
      ) : (
        <section className="relative rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-5">
          {isHost && (
            <div className="absolute right-4 top-4 z-10">
              <SessionTemplateBookmarkButton
                session={session}
                onTemplateChange={() => void loadBundle()}
                onNotify={showToast}
              />
            </div>
          )}

          <div
            className={`flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between ${
              isHost ? 'pr-12' : ''
            }`}
          >
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    session.status === 'active'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : session.status === 'paused'
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                  }`}
                >
                  {session.status === 'active' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                  {session.status === 'active'
                    ? 'LIVE'
                    : session.status === 'paused'
                      ? 'EN PAUSE'
                      : 'TERMINÉE'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800/80 px-2.5 py-0.5 text-xs text-zinc-300">
                  {session.mode === 'coop' ? <Users className="h-3 w-3" /> : <Swords className="h-3 w-3" />}
                  {session.mode === 'coop'
                    ? 'Coopératif'
                    : session.mode === 'competitive_teams'
                      ? 'Compétitif Équipes'
                      : 'Compétitif Solo'}
                </span>
              </div>

              <h1 className="font-display text-2xl font-bold text-zinc-100">{session.title}</h1>
              {session.description && <p className="text-xs text-zinc-400">{session.description}</p>}
            </div>

            {/* Chrono + Host Controls */}
            <div className="flex flex-wrap items-center gap-3">
              <div
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
                  isTimeUp
                    ? 'border-amber-500/60 bg-amber-950/30'
                    : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <Clock className={`h-5 w-5 ${isTimeUp ? 'text-amber-400 animate-pulse' : 'text-emerald-400'}`} />
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                    {isCompleted ? 'Durée finale' : isTimeUp ? 'Temps écoulé' : 'Temps restant'}
                  </p>
                  <p className="font-mono-num text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
                    {formatClock(isCompleted ? elapsed : remaining)}
                  </p>
                </div>
              </div>

              {isHost && !isCompleted && (
                <div className="flex items-center gap-2">
                  {session.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange('pause')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-3 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                    >
                      <Pause className="h-4 w-4" />
                      Pause
                    </button>
                  )}
                  {session.status === 'paused' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange('resume')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-3 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Reprendre
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleStatusChange('complete')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 cursor-pointer"
                    title="Terminer la session"
                  >
                    <Flag className="h-4 w-4" />
                    Finir
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Pace comparison: Progress vs Time */}
          <div className="mt-5 grid gap-3 border-t border-zinc-800/80 pt-4 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-zinc-400">Avancement global des défis</span>
                <span className="font-mono-num font-bold text-emerald-400">
                  {standings.overallCompletionPct}% ({standings.completedChallengesCount}/
                  {standings.totalChallengeInstances})
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${standings.overallCompletionPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-zinc-400">Temps écoulé</span>
                <span className="font-mono-num font-semibold text-zinc-300">{timePct}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                  style={{ width: `${timePct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Rythme global & prochain créneau photo */}
          {!isCompleted && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  globalPace.status === 'ahead' || globalPace.status === 'completed'
                    ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                    : globalPace.status === 'behind'
                      ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                      : 'border-indigo-500/35 bg-indigo-500/15 text-indigo-300'
                }`}
              >
                <TrendingUp className="h-3 w-3" />
                {globalPace.label}
              </span>

              {photoCountdown && photoCountdown.currentSlotFilled && photoCountdown.nextSlot !== null && photoCountdown.secondsUntilNextSlot !== null && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
                  <Camera className="h-3 w-3 text-amber-300" />
                  Prochaine photo H{photoCountdown.nextSlot} dans{' '}
                  <strong className="font-mono-num text-zinc-100">
                    {formatHumanDuration(Math.max(60, photoCountdown.secondsUntilNextSlot))}
                  </strong>
                </span>
              )}
            </div>
          )}

          {/* Alert controls bar (Sons, Vibrations, Notifications PWA) */}
          {!isCompleted && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-3">
              <span className="text-[11px] font-medium text-zinc-500">Alertes :</span>
              <button
                type="button"
                onClick={() => updateAlertPrefs({ soundEnabled: !alertPrefs.soundEnabled })}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  alertPrefs.soundEnabled
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-500'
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
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    alertPrefs.vibrationEnabled
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-500'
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
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    alertPrefs.notificationsEnabled && notifPermission === 'granted'
                      ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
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
          )}
        </section>
      )}

      {/* Alerte fin du compte à rebours global */}
      {isTimeUp && !countdownDismissed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/15 px-4 py-3.5">
          <div className="flex items-center gap-3 text-sm text-amber-100">
            <Flag className="h-5 w-5 text-amber-300 shrink-0" />
            <div>
              <p className="font-semibold">Temps écoulé (00:00:00) !</p>
              <p className="text-xs text-amber-200/80">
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
                className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300 cursor-pointer"
              >
                Clôturer la session
              </button>
            )}
            <button
              type="button"
              onClick={() => setCountdownDismissed(true)}
              className="rounded-xl border border-amber-500/40 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/15 cursor-pointer"
            >
              Plus tard
            </button>
          </div>
        </div>
      )}

      {/* Rappel photo horaire */}
      {missingPhotoReminder && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-200">
            <BellRing className="h-4 w-4 text-amber-400 shrink-0 animate-bounce" />
            <span>
              <strong>Rappel photo (H{missingPhotoReminder.slot})</strong> — Pensez à poster la photo de cette heure pour{' '}
              <em>{missingPhotoReminder.challenge.title}</em> !
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab('challenges');
              setFilterScope('all');
              setFilterCategory('all');
              setHideCompleted(false);
              setSearchQuery(missingPhotoReminder.challenge.title);
            }}
            className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-300 cursor-pointer"
          >
            Prendre la photo
          </button>
        </div>
      )}

      {/* Navigation Tabs (masqués en salle d'attente pour éviter les onglets vides/doublons) */}
      {!isWaiting ? (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { key: 'challenges' as TabKey, label: 'Défis', icon: CheckCircle2, count: challenges.length },
            { key: 'leaderboard' as TabKey, label: 'Équipe', icon: Trophy, count: participants.length },
            { key: 'feed' as TabKey, label: 'Fil Live', icon: Activity, count: activeLogs.length },
            { key: 'photos' as TabKey, label: 'Photos', icon: Camera, count: photoLogs.length },
            { key: 'recap' as TabKey, label: 'Stats', icon: BarChart3 },
          ].map(({ key, label, icon: Icon, count }) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === key
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {typeof count === 'number' && (
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono-num text-[10px] ${
                    activeTab === key ? 'bg-zinc-950/15 text-zinc-900' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-bold text-zinc-100">
              Aperçu des défis ({challenges.length})
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
              <Lock className="h-3 w-3" />
              Verrouillés avant le départ
            </span>
          </div>
        </div>
      )}

      {/* TAB 1: CHALLENGES (toujours visible en waiting pour préparer/éditer la liste) */}
      {(isWaiting || activeTab === 'challenges') && (
        <div className="space-y-3">
          {/* Barre sticky de recherche & filtres (reste immobile sous le pouce sur mobile) */}
          <div className="sticky top-16 z-20 -mx-4 px-4 py-2.5 bg-zinc-950/92 backdrop-blur-md border-y border-zinc-800/70 space-y-2">
            {/* Ligne 1 : Recherche + actions hôte */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  disabled={manageMode}
                  placeholder="Rechercher un défi..."
                  className="h-9 w-full rounded-xl border border-zinc-800 bg-zinc-900/90 pl-8 pr-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-50"
                />
                {searchQuery && !manageMode && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {isHost && !isCompleted && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setManageMode((v) => !v)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      manageMode
                        ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>{manageMode ? 'OK' : 'Gérer'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingChallenge(null);
                      setChallengeModalOpen(true);
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-xl bg-emerald-500 px-2.5 sm:px-3.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span className="hidden sm:inline">Nouveau défi</span>
                    <span className="sm:hidden">Défi</span>
                  </button>
                </div>
              )}
            </div>

            {/* Ligne 2 : Rangée horizontale unique et stable de filtres (zéro reflow vertical) */}
            {!manageMode && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {visibleCategoryChips.map((cat) => {
                  const active = filterCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setFilterCategory(cat.key)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-zinc-100 text-zinc-950 font-semibold'
                          : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <span
                        className={`font-mono-num text-[10px] ${
                          active ? 'text-zinc-700' : 'text-zinc-500'
                        }`}
                      >
                        {cat.count}
                      </span>
                    </button>
                  );
                })}

                <span className="mx-0.5 h-4 w-px shrink-0 bg-zinc-800" aria-hidden="true" />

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
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-300 font-semibold'
                          : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {scopeOpt.label}
                    </button>
                  );
                })}

                {!isWaiting && (
                  <button
                    type="button"
                    onClick={() => setHideCompleted((v) => !v)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      hideCompleted
                        ? 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-300 font-semibold'
                        : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <EyeOff className="h-3 w-3" />
                    <span>À faire</span>
                    {completedCount > 0 && (
                      <span className="font-mono-num text-[10px] opacity-75">
                        ({challenges.length - completedCount})
                      </span>
                    )}
                  </button>
                )}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 hover:text-zinc-100 whitespace-nowrap cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    Effacer
                  </button>
                )}
              </div>
            )}
          </div>

          {manageMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-200">
              <span>
                Mode gestion actif : utilise les flèches pour réorganiser l’ordre, ou modifie / supprime un défi.
              </span>
              <button
                type="button"
                onClick={() => setManageMode(false)}
                className="rounded-lg bg-indigo-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-400 cursor-pointer"
              >
                Terminer
              </button>
            </div>
          )}

          {/* Zone de liste à hauteur minimale stable (évite le saut de scroll mobile quand un filtre réduit la liste) */}
          <div className="min-h-[65dvh] space-y-3">
            {hasActiveFilters && !manageMode && filteredChallenges.length > 0 && (
              <p className="text-[11px] text-zinc-500">
                {filteredChallenges.length} défi{filteredChallenges.length > 1 ? 's' : ''} affiché
                {filteredChallenges.length > 1 ? 's' : ''} sur {challenges.length}
              </p>
            )}

            {filteredChallenges.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center">
                <p className="text-sm text-zinc-300">
                  {challenges.length === 0
                    ? 'Aucun défi dans cette session pour le moment.'
                    : 'Aucun défi ne correspond aux filtres sélectionnés.'}
                </p>
                {hasActiveFilters && !manageMode && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-3 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {activeFilteredChallenges.length > 0 && (
                  <div className="grid gap-3.5 md:grid-cols-2">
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
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400/90">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Défi{completedFilteredChallenges.length > 1 ? 's' : ''} terminé
                        {completedFilteredChallenges.length > 1 ? 's' : ''} (
                        {completedFilteredChallenges.length})
                      </span>
                      <span className="h-px flex-1 bg-zinc-800/80" aria-hidden="true" />
                    </div>
                    <div className="grid gap-3.5 md:grid-cols-2">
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
        <div className="space-y-5">
          {/* Classement Équipes si mode teams */}
          {session.mode === 'competitive_teams' && standings.teams.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {standings.teams.map((team, idx) => (
                <div
                  key={team.teamName}
                  className={`rounded-2xl border p-4 ${
                    idx === 0
                      ? 'border-amber-500/40 bg-amber-500/5'
                      : 'border-zinc-800 bg-zinc-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-lg font-bold text-amber-300">#{idx + 1}</span>
                      <h3 className="font-display text-lg font-bold text-zinc-100">{team.teamName}</h3>
                    </div>
                    <span className="font-mono-num text-xl font-bold text-emerald-400">
                      {team.points} pts
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    {team.completionPct}% complété · {team.members.map((m) => m.profile.display_name).join(', ')}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {standings.participants.map((p, idx) => (
              <div
                key={p.userId}
                className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono-num text-base font-bold w-6 text-center ${
                      idx === 0
                        ? 'text-amber-400'
                        : idx === 1
                          ? 'text-zinc-300'
                          : idx === 2
                            ? 'text-amber-600'
                            : 'text-zinc-500'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <Avatar name={p.profile.display_name} src={p.profile.avatar_url} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold text-zinc-100">{p.profile.display_name}</p>
                      {p.teamName && (
                        <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                          {p.teamName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400">
                      {p.completedIndividual}/{p.totalIndividual} défis perso · {p.actionsCount} actions
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {p.userId !== profile.id && !addedFriendIds.has(p.userId) && (
                    <button
                      type="button"
                      onClick={() => void handleAddFriendFromSession(p.userId)}
                      title="Ajouter en ami"
                      className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-400 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <div className="text-right">
                    <p className="font-mono-num text-base font-bold text-emerald-400">
                      {session.mode === 'coop' ? `${p.completionPct}%` : `${p.points} pts`}
                    </p>
                    <p className="font-mono-num text-[11px] text-zinc-500">
                      {session.mode === 'coop' ? `${p.points} pts` : `${p.completionPct}% perso`}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE ACTIVITY FEED */}
      {!isWaiting && activeTab === 'feed' && (
        <div className="space-y-2.5">
          {activeLogs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
              Aucune activité enregistrée pour le moment. Coche un défi pour lancer la machine !
            </div>
          ) : (
            activeLogs.map((log) => {
              const ch = challengeMap.get(log.challenge_id);
              const player = participants.find((p) => p.user_id === log.user_id)?.profile;
              const playerName = getParticipantName(participants, log.user_id);
              const canUndo = canLogProgress && (log.user_id === profile.id || isHost);

              return (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/55 px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={playerName} src={player?.avatar_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm text-zinc-200">
                        <strong className="font-semibold text-zinc-100">{playerName}</strong>{' '}
                        {ch?.type === 'boolean' ? (
                          <span className="text-emerald-400">a validé {ch.title}</span>
                        ) : ch?.type === 'photo_periodic' ? (
                          <span className="text-amber-300">
                            a posté la photo H{log.slot_index || '?'}
                          </span>
                        ) : (
                          <>
                            <span className="font-mono-num font-bold text-emerald-400">
                              +{formatChallengeValue(ch?.type || 'counter', log.delta_value, ch?.unit || '')}
                            </span>{' '}
                            <span className="text-zinc-400">sur {ch?.title}</span>
                          </>
                        )}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-zinc-500">
                        <span>{formatRelativeTime(log.created_at)}</span>
                        {log.note && (
                          <>
                            <span>•</span>
                            <span className="truncate text-zinc-400">« {log.note} »</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {log.photo_url && (
                      <button
                        type="button"
                        onClick={() => setLightboxLog(log)}
                        className="h-10 w-10 overflow-hidden rounded-lg border border-zinc-700 cursor-pointer"
                      >
                        <img
                          src={log.photo_url}
                          alt="Miniature"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}
                    {canUndo && (
                      <button
                        type="button"
                        onClick={() => void handleUndo(log)}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                        title="Annuler cette entrée"
                      >
                        <Undo2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 4: PHOTO GALLERY */}
      {!isWaiting && activeTab === 'photos' && (
        <div>
          {photoLogs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center">
              <Camera className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="mt-2 text-sm text-zinc-300">Aucune photo souvenir pour le moment</p>
              <p className="mt-1 text-xs text-zinc-500">
                Ajoute des photos depuis la carte « 1 photo / heure » dans l’onglet Défis.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[...photoLogs]
                .sort((a, b) => (a.slot_index || 0) - (b.slot_index || 0))
                .map((log) => {
                  const author = getParticipantName(participants, log.user_id);
                  return (
                    <div
                      key={log.id}
                      onClick={() => setLightboxLog(log)}
                      className="group overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 cursor-pointer hover:border-emerald-500/40 transition-all"
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-zinc-950">
                        <img
                          src={log.photo_url || log.photo_path || ''}
                          alt={log.note || 'Photo défi'}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        {log.slot_index && (
                          <span className="absolute left-3 top-3 rounded-lg bg-zinc-950/80 px-2 py-1 font-mono-num text-xs font-bold text-emerald-400 backdrop-blur-sm">
                            Heure {log.slot_index}
                          </span>
                        )}
                      </div>
                      <div className="p-3.5">
                        <p className="text-sm font-medium text-zinc-100 truncate">
                          {log.note || `Souvenir H${log.slot_index || ''}`}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          Par {author} · {formatRelativeTime(log.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: RECAP & CHARTS */}
      {!isWaiting && activeTab === 'recap' && <SessionRecapCharts bundle={bundle} />}

      {/* Floating Undo Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 z-40 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-zinc-700 bg-zinc-900/95 px-4 py-3 shadow-2xl backdrop-blur-md max-w-[calc(100vw-2rem)]">
          <span className="text-xs font-medium text-zinc-100">{toast.text}</span>
          {toast.log && (
            <button
              type="button"
              onClick={() => void handleUndo(toast.log!)}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-zinc-700 cursor-pointer shrink-0"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Annuler
            </button>
          )}
        </div>
      )}

      {/* Lightbox Photo Modal */}
      {lightboxLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxLog(null)}
        >
          <div
            className="relative max-w-3xl w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxLog.photo_url || lightboxLog.photo_path || ''}
              alt={lightboxLog.note || 'Photo souvenir'}
              className="max-h-[75vh] w-full object-contain bg-black"
            />
            <div className="flex items-center justify-between gap-4 p-4 border-t border-zinc-800">
              <div>
                <p className="text-sm font-semibold text-zinc-100">
                  {lightboxLog.note || `Photo H${lightboxLog.slot_index || ''}`}
                </p>
                <p className="text-xs text-zinc-400">
                  Postée par {getParticipantName(participants, lightboxLog.user_id)} ·{' '}
                  {formatRelativeTime(lightboxLog.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxLog.photo_url || lightboxLog.photo_path || '#'}
                  download={`rushdefis-h${lightboxLog.slot_index || 'photo'}.webp`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Télécharger
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxLog(null)}
                  className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
