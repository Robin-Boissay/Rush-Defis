import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ChevronRight, Clock, Flame, Hash, History, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { SessionBundle } from '../types';
import {
  computeStandings,
  getActiveLogs,
  getCurrentPhotoSlot,
  getSessionRemainingSeconds,
} from '../lib/stats';
import { formatClock, formatShortDate } from '../lib/format';
import { Avatar } from '../components/Avatar';

export function HomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [loading, setLoading] = useState(true);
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

  if (!profile) return null;

  const firstName = profile.display_name.split(' ')[0];
  const liveSessions = bundles.filter((b) => b.session.status !== 'completed');
  const completedSessions = bundles.filter((b) => b.session.status === 'completed');
  const recentPastSessions = completedSessions.slice(0, 3);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
          Salut {firstName}
        </h1>
      </header>

      {/* Actions principales : Créer, Rejoindre, Anciennes sessions */}
      <section aria-label="Actions principales" className="space-y-3">
        <button
          type="button"
          onClick={() => navigate('/sessions/new')}
          className="group flex w-full items-center justify-between gap-4 rounded-2xl bg-emerald-500 px-5 py-4 text-left text-zinc-950 shadow-lg shadow-emerald-500/10 transition-all hover:bg-emerald-400 active:scale-[0.99] cursor-pointer"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-950/15">
              <Plus className="h-6 w-6 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold leading-tight sm:text-lg">
                Nouvelle session
              </p>
              <p className="mt-0.5 text-xs font-medium text-zinc-950/75">
                Créer un défi entre amis
              </p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-zinc-950/70 transition-transform group-hover:translate-x-0.5" />
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => navigate('/join')}
            className="group flex flex-col justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 text-left transition-all hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99] cursor-pointer"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-emerald-400">
              <Hash className="h-4 w-4" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-zinc-100 sm:text-base">Rejoindre</p>
              <p className="mt-0.5 text-xs text-zinc-400">Code ou lien</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/history')}
            className="group flex flex-col justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 text-left transition-all hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99] cursor-pointer"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-amber-400">
              <History className="h-4 w-4" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-zinc-100 sm:text-base">Anciennes</p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {loading
                  ? 'Historique'
                  : completedSessions.length > 0
                    ? `${completedSessions.length} terminée${completedSessions.length > 1 ? 's' : ''}`
                    : 'Voir l’historique'}
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Sessions en cours / en attente */}
      {(loading || liveSessions.length > 0) && (
        <section className="space-y-2.5">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Flame className="h-3.5 w-3.5 text-emerald-400" />
            En cours
          </h2>

          {loading ? (
            <div
              aria-label="Chargement des sessions"
              className="h-28 animate-pulse rounded-2xl border border-zinc-800/70 bg-zinc-900/40"
            />
          ) : (
            <div className="space-y-3">
              {liveSessions.map((bundle) => {
                const { session, participants, challenges, logs } = bundle;
                const standings = computeStandings(bundle);
                const remaining = getSessionRemainingSeconds(session, nowMs);
                const isLive = session.status === 'active';
                const isPaused = session.status === 'paused';
                const activeLogs = getActiveLogs(logs);

                const pendingPhotoSlot = isLive
                  ? (challenges
                      .filter((c) => c.type === 'photo_periodic')
                      .map((c) => {
                        const slot = getCurrentPhotoSlot(session, c, nowMs);
                        const filled = activeLogs.some(
                          (l) => l.challenge_id === c.id && l.slot_index === slot,
                        );
                        return filled ? null : slot;
                      })
                      .find((s): s is number => s !== null) ?? null)
                  : null;

                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => navigate(`/sessions/${session.id}`)}
                    className="group w-full rounded-2xl border border-zinc-800 bg-zinc-900/75 p-4 text-left transition-all hover:border-emerald-500/40 active:scale-[0.99] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isLive
                            ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                            : isPaused
                              ? 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                              : 'border border-indigo-500/30 bg-indigo-500/15 text-indigo-300'
                        }`}
                      >
                        {isLive && (
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                        )}
                        {isLive ? 'En cours' : isPaused ? 'En pause' : 'En attente'}
                      </span>

                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono-num text-sm font-bold text-zinc-100">
                        <Clock className="h-3.5 w-3.5 text-emerald-400" />
                        {formatClock(remaining)}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <h3 className="truncate font-display text-lg font-bold text-zinc-100 transition-colors group-hover:text-emerald-300">
                        {session.title}
                      </h3>
                      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-400" />
                    </div>

                    {pendingPhotoSlot !== null && (
                      <div className="mt-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                          <Camera className="h-3 w-3" />
                          Photo H{pendingPhotoSlot} à prendre
                        </span>
                      </div>
                    )}

                    <div className="mt-3.5 flex items-center gap-3">
                      <div className="flex shrink-0 -space-x-1.5">
                        {participants.slice(0, 4).map((p) => (
                          <Avatar
                            key={p.id}
                            name={p.profile?.display_name || 'Ami'}
                            src={p.profile?.avatar_url}
                            size="xs"
                            className="ring-2 ring-zinc-900"
                          />
                        ))}
                      </div>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                          style={{ width: `${standings.overallCompletionPct}%` }}
                        />
                      </div>
                      <span className="w-9 text-right font-mono-num text-xs font-bold text-emerald-400">
                        {standings.overallCompletionPct}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Accès rapide aux dernières sessions terminées */}
      {!loading && recentPastSessions.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Dernières sessions
            </h2>
            {completedSessions.length > recentPastSessions.length && (
              <button
                type="button"
                onClick={() => navigate('/history')}
                className="text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Tout voir
              </button>
            )}
          </div>

          <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-900/50">
            {recentPastSessions.map((bundle) => {
              const standings = computeStandings(bundle);
              return (
                <button
                  key={bundle.session.id}
                  type="button"
                  onClick={() => navigate(`/sessions/${bundle.session.id}`)}
                  className="group flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-zinc-900 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-semibold text-zinc-100 group-hover:text-emerald-300 transition-colors">
                      {bundle.session.title}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {formatShortDate(bundle.session.started_at || bundle.session.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-emerald-400">
                      {standings.overallCompletionPct}%
                    </span>
                    <ChevronRight className="h-4 w-4 text-zinc-600 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-300" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
