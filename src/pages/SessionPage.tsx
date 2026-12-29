import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  Pause,
  Play,
  Plus,
  Share2,
  Swords,
  Trash2,
  Trophy,
  Undo2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { Challenge, ProgressLog, SessionBundle } from '../types';
import {
  computeStandings,
  getActiveLogs,
  getCurrentPhotoSlot,
  getParticipantName,
  getSessionElapsedSeconds,
  getSessionRemainingSeconds,
} from '../lib/stats';
import {
  formatChallengeValue,
  formatClock,
  formatRelativeTime,
} from '../lib/format';
import type { CompressedImage } from '../lib/imageCompression';
import { Avatar } from '../components/Avatar';
import { ChallengeCard } from '../components/ChallengeCard';
import { InviteModal } from '../components/InviteModal';
import { SessionRecapCharts } from '../components/SessionRecapCharts';

type TabKey = 'challenges' | 'leaderboard' | 'feed' | 'photos' | 'recap';

export function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [bundle, setBundle] = useState<SessionBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('challenges');
  const [filterScope, setFilterScope] = useState<'all' | 'collective' | 'individual'>('all');
  const [nowMs, setNowMs] = useState(Date.now());
  const [inviteOpen, setInviteOpen] = useState(false);
  const [lightboxLog, setLightboxLog] = useState<ProgressLog | null>(null);
  const [toast, setToast] = useState<{ text: string; log?: ProgressLog } | null>(null);
  const [addingQuickChallenge, setAddingQuickChallenge] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [addedFriendIds, setAddedFriendIds] = useState<Set<string>>(new Set());

  const loadBundle = useCallback(async () => {
    if (!id) return;
    const data = await dataService.getSessionBundle(id);
    setBundle(data);
    setLoading(false);
    if (data?.session.status === 'completed') {
      setActiveTab((prev) => (prev === 'challenges' ? 'recap' : prev));
    }
  }, [id]);

  useEffect(() => {
    void loadBundle();
  }, [loadBundle]);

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
  const isCompleted = session.status === 'completed';
  const elapsed = getSessionElapsedSeconds(session, nowMs);
  const remaining = getSessionRemainingSeconds(session, nowMs);
  const timePct = Math.min(100, Math.round((elapsed / Math.max(1, session.duration_seconds)) * 100));
  const standings = computeStandings(bundle);
  const activeLogs = getActiveLogs(logs).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
  const photoLogs = activeLogs.filter((l) => Boolean(l.photo_url || l.photo_path));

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

  const showToast = (text: string, log?: ProgressLog) => {
    setToast({ text, log });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5500);
  };

  const handleLog = async (params: {
    challenge: Challenge;
    deltaValue: number;
    slotIndex?: number | null;
    note?: string | null;
    compressedPhoto?: CompressedImage | null;
  }) => {
    const created = await dataService.addProgressLog({
      sessionId: session.id,
      challengeId: params.challenge.id,
      userId: profile.id,
      deltaValue: params.deltaValue,
      slotIndex: params.slotIndex,
      note: params.note,
      compressedPhoto: params.compressedPhoto,
    });
    await loadBundle();
    const label =
      params.challenge.type === 'boolean'
        ? `${params.challenge.title} validé !`
        : params.challenge.type === 'photo_periodic'
          ? `Photo H${params.slotIndex || 1} ajoutée !`
          : `+${formatChallengeValue(params.challenge.type, params.deltaValue, params.challenge.unit)} sur ${params.challenge.title}`;
    showToast(label, created);
  };

  const handleUndo = async (log: ProgressLog) => {
    await dataService.undoProgressLog(log.id);
    setToast(null);
    await loadBundle();
  };

  const handleStatusChange = async (action: 'start' | 'pause' | 'resume' | 'complete') => {
    if (action === 'complete') {
      const ok = window.confirm(
        'Terminer définitivement la session ? Elle passera dans l’historique avec son bilan final.',
      );
      if (!ok) return;
    }
    await dataService.updateSessionStatus(session, action);
    await loadBundle();
    if (action === 'complete') {
      setActiveTab('recap');
    }
  };

  const handleQuickAddChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await dataService.addChallengeToSession(
      session.id,
      {
        title: quickTitle.trim(),
        category: 'fun',
        scope: 'collective',
        type: 'boolean',
        target_value: 1,
        unit: '',
        quick_steps: [1],
        points: 100,
        interval_minutes: null,
      },
      challenges.length,
    );
    setQuickTitle('');
    setAddingQuickChallenge(false);
    await loadBundle();
  };

  const handleDeleteSession = async () => {
    const ok = window.confirm('Supprimer définitivement cette session et toutes ses données ?');
    if (!ok) return;
    await dataService.deleteSession(session.id);
    navigate('/');
  };

  const handleAddFriendFromSession = async (targetUserId: string) => {
    await dataService.sendFriendRequestById(profile.id, targetUserId);
    setAddedFriendIds((prev) => new Set(prev).add(targetUserId));
    showToast('Demande d’ami envoyée !');
  };

  const filteredChallenges = challenges.filter((c) =>
    filterScope === 'all' ? true : c.scope === filterScope,
  );
  const challengeMap = new Map(challenges.map((c) => [c.id, c]));

  return (
    <div className="space-y-5">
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
          {isHost && (
            <button
              type="button"
              onClick={() => void handleDeleteSession()}
              className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-500 hover:border-rose-500/40 hover:text-rose-400 cursor-pointer"
              title="Supprimer la session"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Hero Chrono Card */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  session.status === 'active'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : session.status === 'paused'
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : session.status === 'completed'
                        ? 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                        : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                }`}
              >
                {session.status === 'active' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                )}
                {session.status === 'active'
                  ? 'LIVE'
                  : session.status === 'paused'
                    ? 'EN PAUSE'
                    : session.status === 'completed'
                      ? 'TERMINÉE'
                      : 'EN ATTENTE'}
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
            <div className="flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3">
              <Clock className="h-5 w-5 text-emerald-400" />
              <div>
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  {isCompleted ? 'Durée finale' : 'Temps restant'}
                </p>
                <p className="font-mono-num text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
                  {formatClock(isCompleted ? elapsed : remaining)}
                </p>
              </div>
            </div>

            {isHost && !isCompleted && (
              <div className="flex items-center gap-2">
                {session.status === 'waiting' && (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange('start')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-3 text-xs font-bold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Lancer
                  </button>
                )}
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
      </section>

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
              setFilterScope('collective');
            }}
            className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-300 cursor-pointer"
          >
            Prendre la photo
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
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

      {/* TAB 1: CHALLENGES */}
      {activeTab === 'challenges' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {[
                { key: 'all' as const, label: 'Tous' },
                { key: 'collective' as const, label: 'Collectifs' },
                { key: 'individual' as const, label: 'Par personne' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFilterScope(f.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    filterScope === f.key
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                      : 'text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {isHost && !isCompleted && (
              <button
                type="button"
                onClick={() => setAddingQuickChallenge((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Défi bonus
              </button>
            )}
          </div>

          {addingQuickChallenge && (
            <form
              onSubmit={(e) => void handleQuickAddChallenge(e)}
              className="flex gap-2 rounded-xl border border-zinc-800 bg-zinc-900 p-3"
            >
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Nouveau défi bonus (ex : Manger un citron)..."
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 cursor-pointer"
              >
                Ajouter
              </button>
            </form>
          )}

          <div className="grid gap-3.5 md:grid-cols-2">
            {filteredChallenges.map((c) => (
              <ChallengeCard
                key={c.id}
                session={session}
                challenge={c}
                participants={participants}
                logs={logs}
                currentUserId={profile.id}
                nowMs={nowMs}
                disabled={isCompleted}
                onLog={handleLog}
                onUndo={handleUndo}
              />
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: LEADERBOARD / SQUAD */}
      {activeTab === 'leaderboard' && (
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
      {activeTab === 'feed' && (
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
              const canUndo = !isCompleted && (log.user_id === profile.id || isHost);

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
      {activeTab === 'photos' && (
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
      {activeTab === 'recap' && <SessionRecapCharts bundle={bundle} />}

      {/* Floating Undo Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 z-40 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-zinc-700 bg-zinc-900/95 px-4 py-3 shadow-2xl backdrop-blur-md">
          <span className="text-xs font-medium text-zinc-100">{toast.text}</span>
          {toast.log && (
            <button
              type="button"
              onClick={() => void handleUndo(toast.log!)}
              className="inline-flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-zinc-700 cursor-pointer"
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

      <InviteModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        sessionTitle={session.title}
        inviteCode={session.invite_code}
      />
    </div>
  );
}
