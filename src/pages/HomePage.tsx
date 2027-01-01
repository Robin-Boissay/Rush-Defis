import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  ChevronRight,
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
  getSessionElapsedSeconds,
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
    <div className="mx-auto flex w-full min-w-0 max-w-xl flex-col gap-6 py-2 sm:py-6 md:min-h-[calc(100dvh-10rem)] md:justify-center">
      {/* En-tête éditorial sobre */}
      <header className="animate-home-enter space-y-1.5">
        <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
          {loading
            ? 'SYNCHRONISATION'
            : liveSessions.length > 0
              ? `EN DIRECT · ${liveSessions.length} SESSION${liveSessions.length > 1 ? 'S' : ''}`
              : 'PRÊT À LANCER'}
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
          Salut {firstName}
        </h1>
        {isFirstVisit && (
          <p className="max-w-md text-sm leading-relaxed text-ink-secondary">
            Lance un défi chronométré avec tes amis ou entre un code pour rejoindre une partie en cours.
          </p>
        )}
      </header>

      {loading ? (
        <div aria-label="Chargement des sessions" className="space-y-3">
          <div className="h-44 animate-pulse rounded-xl border border-hairline bg-surface" />
          <div className="h-12 animate-pulse rounded-lg border border-hairline bg-surface" />
        </div>
      ) : (
        <>
          {/* Session(s) active(s) — point focal unique */}
          {liveSessions.length > 0 && (
            <section className="animate-home-enter space-y-3" style={{ animationDelay: '45ms' }}>
              {liveSessions.map((bundle) => {
                const { session, participants, challenges, logs } = bundle;
                const standings = computeStandings(bundle);
                const remaining = getSessionRemainingSeconds(session, nowMs);
                const elapsed = getSessionElapsedSeconds(session, nowMs);
                const timePct = Math.min(
                  100,
                  Math.max(0, Math.round((elapsed / Math.max(1, session.duration_seconds)) * 100)),
                );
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

                const statusLabel = isLive ? 'En cours' : isPaused ? 'En pause' : 'En attente';
                const statusColor = isLive
                  ? 'text-ink-secondary'
                  : isPaused
                    ? 'text-ink-muted'
                    : 'text-steel';
                const dotColor = isLive
                  ? 'bg-sage'
                  : isPaused
                    ? 'bg-ink-muted'
                    : 'bg-steel';

                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => navigate(`/sessions/${session.id}`)}
                    className="group w-full rounded-xl border border-hairline bg-surface p-5 text-left transition-colors hover:border-hairline-strong hover:bg-surface-elevated/60 active:scale-[0.995] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
                  >
                    {/* Ligne statut + participants */}
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`inline-flex items-center gap-2 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] ${statusColor}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                        {statusLabel}
                        <span className="text-ink-muted">
                          · {participants.length} joueur{participants.length > 1 ? 's' : ''}
                        </span>
                      </span>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary transition-colors group-hover:text-ink">
                        Ouvrir
                        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>

                    {/* Titre + Chrono suisse en vedette */}
                    <div className="mt-3 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                      <h2 className="truncate font-display text-xl font-bold tracking-tight text-ink">
                        {session.title}
                      </h2>
                      <p className="font-mono-num text-3xl sm:text-[32px] font-bold tracking-tight text-ink leading-none pt-1 sm:pt-0">
                        {formatClock(remaining)}
                      </p>
                    </div>

                    {/* Jauge unifiée : avancement défis + repère temps écoulé */}
                    <div className="mt-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-secondary">Avancement des défis</span>
                        <span className="font-mono-num font-bold text-sage">
                          {standings.overallCompletionPct}%
                        </span>
                      </div>
                      <div className="relative h-1.5 w-full rounded-full bg-surface-elevated">
                        <div
                          className="h-full rounded-full bg-sage transition-all duration-500"
                          style={{ width: `${standings.overallCompletionPct}%` }}
                        />
                        {session.status !== 'waiting' && (
                          <span
                            title={`Temps écoulé : ${timePct}%`}
                            aria-hidden="true"
                            className="absolute -top-0.5 h-2.5 w-0.5 rounded-full bg-ink/85"
                            style={{ left: `calc(${timePct}% - 1px)` }}
                          />
                        )}
                      </div>
                    </div>

                    {/* Pied discret : avatars + rappel photo éventuel */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
                      <div className="flex items-center gap-2">
                        <div className="flex shrink-0 -space-x-1.5">
                          {participants.slice(0, 4).map((p) => (
                            <Avatar
                              key={p.id}
                              name={p.profile?.display_name || 'Ami'}
                              src={p.profile?.avatar_url}
                              size="xs"
                              className="ring-2 ring-surface"
                            />
                          ))}
                        </div>
                        {participants.length > 4 && (
                          <span className="font-mono-num text-[11px] text-ink-muted">
                            +{participants.length - 4}
                          </span>
                        )}
                      </div>

                      {pendingPhotoSlot !== null ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-surface-elevated px-2 py-1 text-xs font-medium text-ink">
                          <Camera className="h-3.5 w-3.5 text-ink-secondary" />
                          Photo H{pendingPhotoSlot} attendue
                        </span>
                      ) : (
                        <span className="font-mono-num text-[11px] text-ink-muted">
                          {standings.completedChallengesCount}/{standings.totalChallengeInstances}{' '}
                          défis validés
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </section>
          )}

          {/* Actions principales — tactiles, contraste maximal, zéro néon */}
          <section
            aria-label="Actions principales"
            className="animate-home-enter space-y-2"
            style={{ animationDelay: liveSessions.length > 0 ? '90ms' : '45ms' }}
          >
            {joinMode ? (
              <form
                key="join-form"
                onSubmit={(e) => void handleJoinSubmit(e)}
                className="animate-home-morph flex h-12 items-center gap-2 rounded-lg border border-ink/40 bg-surface pl-3.5 pr-1.5"
              >
                <Hash className="h-4 w-4 shrink-0 text-copper" />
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
                  className="min-w-0 flex-1 bg-transparent font-mono-num text-sm font-semibold tracking-wider text-ink placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-ink-muted focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={joining || !parsedJoinCode}
                  aria-label="Rejoindre la partie"
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-md bg-ink px-3 text-xs font-display font-bold text-canvas transition-all hover:bg-white active:scale-95 disabled:opacity-35 cursor-pointer"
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
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div key="action-buttons" className="animate-home-morph flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCreateClick}
                  className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-ink px-4 font-display text-sm font-bold text-canvas transition-all hover:bg-white active:scale-[0.985] cursor-pointer ${
                    creatingAnim ? 'animate-home-cta-pop bg-white' : ''
                  }`}
                >
                  <Plus className="h-4 w-4 shrink-0 stroke-[2.5]" />
                  <span className="truncate">Nouvelle session</span>
                </button>

                <button
                  type="button"
                  onClick={openJoinMode}
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-4 font-display text-sm font-bold text-ink transition-colors hover:bg-surface-elevated active:scale-[0.985] cursor-pointer"
                >
                  <Hash className="h-4 w-4 shrink-0 text-copper" />
                  <span>Rejoindre</span>
                </button>
              </div>
            )}

            {joinMode && showDetectedHint && !joinError && (
              <p className="animate-home-enter text-xs text-sage">
                Code détecté : <strong className="font-mono-num">{parsedJoinCode}</strong>
              </p>
            )}

            {joinError && (
              <p role="alert" className="animate-home-enter text-xs text-coral">
                {joinError}
              </p>
            )}
          </section>

          {/* Historique typographique sans boîte superflue (3 sessions max) */}
          {recentPastSessions.length > 0 && (
            <section
              className="animate-home-enter space-y-2 pt-1"
              style={{ animationDelay: liveSessions.length > 0 ? '135ms' : '90ms' }}
            >
              <div className="flex items-center justify-between gap-2 pb-1">
                <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Dernières sessions
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/history')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary transition-colors hover:text-ink cursor-pointer"
                >
                  Tout voir
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="divide-y divide-hairline border-y border-hairline">
                {recentPastSessions.map((bundle) => {
                  const standings = computeStandings(bundle);
                  return (
                    <button
                      key={bundle.session.id}
                      type="button"
                      onClick={() => navigate(`/sessions/${bundle.session.id}`)}
                      className="group flex w-full items-center justify-between gap-3 py-3.5 text-left transition-colors hover:bg-surface/60 px-2 rounded-md cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold text-ink transition-colors group-hover:text-white">
                          {bundle.session.title}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {formatShortDate(bundle.session.started_at || bundle.session.created_at)} ·{' '}
                          {bundle.participants.length} joueur
                          {bundle.participants.length > 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`font-mono-num text-sm font-bold ${
                            standings.overallCompletionPct >= 80
                              ? 'text-sage'
                              : 'text-ink-secondary'
                          }`}
                        >
                          {standings.overallCompletionPct}%
                        </span>
                        <ChevronRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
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
