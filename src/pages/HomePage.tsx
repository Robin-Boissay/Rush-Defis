import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Camera,
  Clock,
  Crown,
  Flame,
  Hash,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { SessionBundle } from '../types';
import {
  computeGlobalStats,
  computeStandings,
  getActiveLogs,
  getCurrentPhotoSlot,
  getSessionRemainingSeconds,
} from '../lib/stats';
import { formatClock, formatHumanDuration, formatShortDate } from '../lib/format';
import { Avatar } from '../components/Avatar';

const MODE_LABELS: Record<string, string> = {
  coop: 'Coopératif',
  competitive_solo: 'Compétitif Solo',
  competitive_teams: 'Équipes',
};

export function HomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [launchingTemplateId, setLaunchingTemplateId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadSessions = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const list = await dataService.listMySessions(profile.id);
      setBundles(list);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !joinCode.trim()) return;
    setJoining(true);
    setJoinError(null);
    try {
      const sessionId = await dataService.joinSessionByCode(profile.id, joinCode);
      setJoinCode('');
      navigate(`/sessions/${sessionId}`);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Code introuvable.');
    } finally {
      setJoining(false);
    }
  };

  const handleQuickLaunchTemplate = async (templateSessionId: string) => {
    if (!profile || launchingTemplateId) return;
    setLaunchingTemplateId(templateSessionId);
    try {
      const created = await dataService.duplicateSession(templateSessionId, profile.id, {
        includeParticipants: true,
      });
      navigate(`/sessions/${created.id}`);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Impossible de relancer ce modèle.');
      setLaunchingTemplateId(null);
    }
  };

  if (!profile) return null;

  const liveSessions = bundles.filter((b) => b.session.status !== 'completed');
  const pastSessions = bundles.filter((b) => b.session.status === 'completed').slice(0, 3);
  const savedTemplates = bundles
    .filter((b) => b.session.host_id === profile.id && Boolean(b.session.is_template))
    .slice(0, 3);
  const globalStats = computeGlobalStats(profile.id, bundles);

  return (
    <div className="space-y-7">
      {/* Greeting + Quick Join */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
            Prêt pour le prochain défi ?
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
            Salut {profile.display_name.split(' ')[0]}
          </h1>
        </div>

        <form onSubmit={(e) => void handleQuickJoin(e)} className="flex flex-col sm:items-end">
          <div className="flex gap-2">
            <div className="relative flex-1 sm:w-52">
              <Hash className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value.toUpperCase());
                  setJoinError(null);
                }}
                placeholder="Code session (RUSH-...)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm font-mono-num uppercase text-zinc-100 placeholder:font-sans placeholder:normal-case placeholder:text-zinc-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={joining || !joinCode.trim()}
              className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-40 cursor-pointer"
            >
              Rejoindre
            </button>
          </div>
          {joinError && <p className="mt-1 text-xs text-rose-400">{joinError}</p>}
        </form>
      </div>

      {/* Quick Metrics Strip (cliquables vers Historique / Stats) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => navigate('/history')}
          className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 text-left hover:border-zinc-700 transition-colors cursor-pointer"
        >
          <p className="text-xs text-zinc-500">Sessions jouées</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-zinc-100">{globalStats.totalSessions}</p>
        </button>
        <button
          type="button"
          onClick={() => navigate('/stats')}
          className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 text-left hover:border-zinc-700 transition-colors cursor-pointer"
        >
          <p className="text-xs text-zinc-500">Complétion moy.</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-400">
            {globalStats.avgCompletionPct}%
          </p>
        </button>
        <button
          type="button"
          onClick={() => navigate('/stats')}
          className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 text-left hover:border-zinc-700 transition-colors cursor-pointer"
        >
          <p className="text-xs text-zinc-500">Heures de rush</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-indigo-300">
            {globalStats.totalHoursPlayed}h
          </p>
        </button>
        <button
          type="button"
          onClick={() => navigate('/stats')}
          className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 text-left hover:border-zinc-700 transition-colors cursor-pointer"
        >
          <p className="text-xs text-zinc-500">Photos souvenirs</p>
          <p className="mt-1 font-mono-num text-2xl font-bold text-amber-300">
            {globalStats.totalPhotos}
          </p>
        </button>
      </div>

      {/* Active / Upcoming Sessions */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-300">
            <Flame className="h-4 w-4 text-emerald-400" />
            Sessions en cours &amp; en attente
          </h2>
          <button
            type="button"
            onClick={() => navigate('/sessions/new')}
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
          >
            + Nouvelle session
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-8 text-center text-sm text-zinc-500">
            Chargement de tes sessions...
          </div>
        ) : liveSessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-8 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-emerald-400/80" />
            <h3 className="mt-3 font-display text-lg font-semibold text-zinc-100">
              Aucune session active
            </h3>
            <p className="mt-1 text-sm text-zinc-400 max-w-md mx-auto">
              Lance ton Marathon 10h avec tes amis (modèle déjà pré-rempli) ou crée ta propre liste de défis.
            </p>
            <button
              type="button"
              onClick={() => navigate('/sessions/new')}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Créer une session
            </button>
          </div>
        ) : (
          <div className="grid gap-4">
            {liveSessions.map((bundle) => {
              const { session, participants, challenges, logs } = bundle;
              const standings = computeStandings(bundle);
              const remaining = getSessionRemainingSeconds(session, nowMs);
              const isLive = session.status === 'active';
              const isPaused = session.status === 'paused';
              const activeLogs = getActiveLogs(logs);
              const leader = standings.participants[0];

              // Vérifie si un créneau photo horaire est en attente
              const pendingPhotoSlot = isLive
                ? challenges
                    .filter((c) => c.type === 'photo_periodic')
                    .map((c) => {
                      const slot = getCurrentPhotoSlot(session, c, nowMs);
                      const filled = activeLogs.some(
                        (l) => l.challenge_id === c.id && l.slot_index === slot,
                      );
                      return filled ? null : slot;
                    })
                    .find((s): s is number => s !== null) ?? null
                : null;

              return (
                <div
                  key={session.id}
                  onClick={() => navigate(`/sessions/${session.id}`)}
                  className="group relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/75 p-5 hover:border-emerald-500/40 transition-all cursor-pointer"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            isLive
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : isPaused
                                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                          }`}
                        >
                          {isLive && (
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          )}
                          {isLive ? 'En cours' : isPaused ? 'En pause' : 'Prêt à démarrer'}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-300">
                          {session.mode === 'coop' ? (
                            <Users className="h-3 w-3" />
                          ) : (
                            <Swords className="h-3 w-3" />
                          )}
                          {MODE_LABELS[session.mode]}
                        </span>
                        <span className="font-mono-num text-xs text-zinc-500">
                          {session.invite_code}
                        </span>
                      </div>

                      <h3 className="font-display text-xl font-bold text-zinc-100 group-hover:text-emerald-300 transition-colors truncate">
                        {session.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-zinc-400">
                        <span>{challenges.length} défis</span>
                        <span>•</span>
                        <span>
                          {standings.completedChallengesCount}/{standings.totalChallengeInstances} objectifs validés
                        </span>
                        {leader && leader.points > 0 && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Crown className="h-3 w-3" />
                              {leader.profile.display_name.split(' ')[0]} ({leader.points} pts)
                            </span>
                          </>
                        )}
                      </div>

                      {pendingPhotoSlot !== null && (
                        <div className="pt-0.5">
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                            <Camera className="h-3 w-3" />
                            Photo H{pendingPhotoSlot} à prendre !
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Right Clock & CTA */}
                    <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 shrink-0">
                      <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2">
                        <Clock className="h-4 w-4 text-emerald-400" />
                        <span className="font-mono-num text-xl font-bold text-zinc-100">
                          {formatClock(remaining)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                        <Play className="h-3.5 w-3.5 fill-emerald-400" />
                        Ouvrir le Live Hub
                      </span>
                    </div>
                  </div>

                  {/* Progress bar + Avatars */}
                  <div className="mt-4 pt-4 border-t border-zinc-800/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <div className="flex -space-x-2">
                        {participants.slice(0, 5).map((p) => (
                          <Avatar
                            key={p.id}
                            name={p.profile?.display_name || 'Ami'}
                            src={p.profile?.avatar_url}
                            size="xs"
                            className="ring-2 ring-zinc-900"
                          />
                        ))}
                      </div>
                      <span className="text-xs text-zinc-400">
                        {participants.map((p) => p.profile?.display_name.split(' ')[0]).join(', ')}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 sm:w-56">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                          style={{ width: `${standings.overallCompletionPct}%` }}
                        />
                      </div>
                      <span className="font-mono-num text-xs font-bold text-emerald-400 w-9 text-right">
                        {standings.overallCompletionPct}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Mes modèles rapides (lancement en 1 clic) */}
      {savedTemplates.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-400">
              <Bookmark className="h-4 w-4 text-amber-400" />
              Lancement rapide — Mes modèles
            </h2>
            <button
              type="button"
              onClick={() => navigate('/sessions/new')}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Tous les modèles
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {savedTemplates.map((tpl) => {
              const isLaunching = launchingTemplateId === tpl.session.id;
              return (
                <div
                  key={tpl.session.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/25 bg-zinc-900/55 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-amber-300/90">
                      <span className="font-semibold">{MODE_LABELS[tpl.session.mode]}</span>
                      <span className="font-mono-num">
                        {formatHumanDuration(tpl.session.duration_seconds)}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-base font-bold text-zinc-100 truncate">
                      {tpl.session.title}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      {tpl.challenges.length} défis · {tpl.participants.length} joueur
                      {tpl.participants.length > 1 ? 's' : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={Boolean(launchingTemplateId)}
                      onClick={() => void handleQuickLaunchTemplate(tpl.session.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                    >
                      {isLaunching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      Relancer
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/sessions/new?from=${encodeURIComponent(tpl.session.id)}`)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                      title="Personnaliser avant de lancer"
                      aria-label={`Personnaliser ${tpl.session.title}`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Past Sessions */}
      {pastSessions.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-zinc-400">
              <Trophy className="h-4 w-4 text-amber-400" />
              Derniers bilans
            </h2>
            <button
              type="button"
              onClick={() => navigate('/history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Tout l’historique
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {pastSessions.map((bundle) => {
              const standings = computeStandings(bundle);
              return (
                <div
                  key={bundle.session.id}
                  onClick={() => navigate(`/sessions/${bundle.session.id}`)}
                  className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 hover:border-zinc-700 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs text-zinc-500">
                    <span>{formatShortDate(bundle.session.started_at || bundle.session.created_at)}</span>
                    <span>{MODE_LABELS[bundle.session.mode]}</span>
                  </div>
                  <h3 className="mt-2 font-display text-base font-bold text-zinc-100 truncate">
                    {bundle.session.title}
                  </h3>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex -space-x-1.5">
                      {bundle.participants.slice(0, 4).map((p) => (
                        <Avatar
                          key={p.id}
                          name={p.profile?.display_name || 'Ami'}
                          src={p.profile?.avatar_url}
                          size="xs"
                          className="ring-2 ring-zinc-900"
                        />
                      ))}
                    </div>
                    <span className="font-mono-num text-sm font-bold text-emerald-400">
                      {standings.overallCompletionPct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
