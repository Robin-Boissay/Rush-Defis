import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  ChevronRight,
  Clock,
  Flame,
  Hash,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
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
import { parseInviteCode } from '../lib/inviteCode';
import { Avatar } from '../components/Avatar';

const MAX_HOME_HISTORY = 3;

export function HomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [joinMode, setJoinMode] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [creatingAnim, setCreatingAnim] = useState(false);

  const joinInputRef = useRef<HTMLInputElement>(null);
  const createTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    if (joinMode) {
      joinInputRef.current?.focus();
    }
  }, [joinMode]);

  useEffect(() => {
    return () => {
      if (createTimerRef.current !== null) {
        window.clearTimeout(createTimerRef.current);
      }
    };
  }, []);

  if (!profile) return null;

  const firstName = profile.display_name.split(' ')[0];
  const liveSessions = bundles.filter((b) => b.session.status !== 'completed');
  const completedSessions = bundles.filter((b) => b.session.status === 'completed');
  const recentPastSessions = completedSessions.slice(0, MAX_HOME_HISTORY);
  const isFirstVisit = !loading && bundles.length === 0;

  const parsedJoinCode = parseInviteCode(joinCode);
  const showDetectedHint =
    Boolean(parsedJoinCode) && parsedJoinCode !== joinCode.trim().toUpperCase();

  const openJoinMode = () => {
    setJoinError(null);
    setJoinMode(true);
  };

  const closeJoinMode = () => {
    setJoinMode(false);
    setJoinCode('');
    setJoinError(null);
  };

  const handleCreateClick = () => {
    if (creatingAnim) return;
    setCreatingAnim(true);
    createTimerRef.current = window.setTimeout(() => {
      navigate('/sessions/new');
    }, 150);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedJoinCode || joining) return;
    setJoining(true);
    setJoinError(null);
    try {
      const sessionId = await dataService.joinSessionByCode(profile.id, parsedJoinCode);
      setJoinCode('');
      setJoinMode(false);
      navigate(`/sessions/${sessionId}`);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Code introuvable.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-lg flex-col justify-center gap-6 py-4">
      <header className="animate-home-enter space-y-1.5 text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl">
          Salut {firstName}
        </h1>
        {isFirstVisit && (
          <p className="mx-auto max-w-xs text-sm text-zinc-400">
            Lance un défi chronométré avec tes amis ou entre un code pour rejoindre une partie.
          </p>
        )}
      </header>

      {loading ? (
        <div aria-label="Chargement des sessions" className="space-y-3">
          <div className="h-28 animate-pulse rounded-2xl border border-zinc-800/70 bg-zinc-900/40" />
          <div className="h-12 animate-pulse rounded-xl border border-zinc-800/70 bg-zinc-900/40" />
        </div>
      ) : (
        <>
          {/* Session en cours prioritaire pour reprendre en 1 tap */}
          {liveSessions.length > 0 && (
            <section className="animate-home-enter space-y-2.5" style={{ animationDelay: '55ms' }}>
              <h2 className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Flame className="h-3.5 w-3.5 text-emerald-400" />
                En cours
              </h2>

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
            </section>
          )}

          {/* Barre d'actions centrée qui se transforme en champ de code au clic sur Rejoindre */}
          <section
            aria-label="Actions principales"
            className="animate-home-enter space-y-2"
            style={{ animationDelay: liveSessions.length > 0 ? '110ms' : '60ms' }}
          >
            {joinMode ? (
              <form
                key="join-form"
                onSubmit={(e) => void handleJoinSubmit(e)}
                className="animate-home-morph flex h-12 items-center gap-2 rounded-xl border border-emerald-500/50 bg-zinc-900/90 pl-3.5 pr-1.5 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/20"
              >
                <Hash className="h-4 w-4 shrink-0 text-emerald-400" />
                <input
                  ref={joinInputRef}
                  type="text"
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(e.target.value);
                    setJoinError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      closeJoinMode();
                    }
                  }}
                  placeholder="Code de la partie (ex : 10H0)"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-label="Code de la partie"
                  className="min-w-0 flex-1 bg-transparent font-mono-num text-sm font-semibold tracking-wider text-zinc-100 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joining || !parsedJoinCode}
                  aria-label="Rejoindre la partie"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-zinc-950 transition-all hover:bg-emerald-400 active:scale-95 disabled:opacity-40 cursor-pointer"
                >
                  {joining ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={closeJoinMode}
                  aria-label="Fermer le champ de code"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div key="action-buttons" className="animate-home-morph flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCreateClick}
                  className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-zinc-950 shadow-md shadow-emerald-500/15 transition-all hover:bg-emerald-400 active:scale-[0.98] cursor-pointer ${
                    creatingAnim ? 'animate-home-cta-pop bg-emerald-400' : ''
                  }`}
                >
                  <Plus className="h-4 w-4 shrink-0 stroke-[2.5]" />
                  <span className="truncate">Nouvelle session</span>
                </button>

                <button
                  type="button"
                  onClick={openJoinMode}
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/85 px-4 text-sm font-semibold text-zinc-100 transition-all hover:border-emerald-500/40 hover:bg-zinc-900 active:scale-[0.98] cursor-pointer"
                >
                  <Hash className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Rejoindre</span>
                </button>
              </div>
            )}

            {joinMode && showDetectedHint && !joinError && (
              <p className="animate-home-enter text-center text-xs text-emerald-400">
                Code détecté : <strong className="font-mono-num">{parsedJoinCode}</strong>
              </p>
            )}

            {joinError && (
              <p role="alert" className="animate-home-enter text-center text-xs text-rose-400">
                {joinError}
              </p>
            )}
          </section>

          {/* Historique compact en bas (limité strictement à 3 sessions max) */}
          {recentPastSessions.length > 0 && (
            <section
              className="animate-home-enter space-y-2.5 pt-1"
              style={{ animationDelay: liveSessions.length > 0 ? '165ms' : '115ms' }}
            >
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Dernières sessions
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/history')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-200 cursor-pointer"
                >
                  Tout voir
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-900/45">
                {recentPastSessions.map((bundle) => {
                  const standings = computeStandings(bundle);
                  return (
                    <button
                      key={bundle.session.id}
                      type="button"
                      onClick={() => navigate(`/sessions/${bundle.session.id}`)}
                      className="group flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-zinc-900/90 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-semibold text-zinc-100 transition-colors group-hover:text-emerald-300">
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
        </>
      )}
    </div>
  );
}
