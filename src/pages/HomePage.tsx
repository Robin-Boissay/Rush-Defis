import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Camera, ChevronRight, Hash, Loader2, Plus, QrCode, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { SessionStatus } from '../types';
import { getCurrentPhotoSlot, getSessionElapsedSeconds, getSessionRemainingSeconds, hasSessionTimeLimit, isTimeRaceSession } from '../lib/stats';
import { formatClock, formatShortDate } from '../lib/format';
import { parseInviteCode } from '../lib/inviteCode';
import { queryKeys } from '../lib/queryClient';
import { Avatar } from '../components/Avatar';
import { QrScannerModal } from '../components/QrScannerModal';

const MAX_HOME_HISTORY = 3;
const MOBILE_BREAKPOINT_PX = 768;
const SHORT_MOBILE_HEIGHT_PX = 700;
const TALL_MOBILE_HEIGHT_PX = 860;
const TINY_MOBILE_HEIGHT_PX = 600;

const LIVE_STATUS_PRIORITY: Record<SessionStatus, number> = {
  active: 0,
  paused: 1,
  waiting: 2,
  completed: 3,
};

function readViewportSize() {
  if (typeof window === 'undefined') {
    return { width: 1024, height: 900 };
  }
  return {
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

function useViewportSize() {
  const [size, setSize] = useState(readViewportSize);

  useEffect(() => {
    const update = () => {
      setSize(readViewportSize());
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return size;
}

export function HomePage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const viewport = useViewportSize();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeLiveIndex, setActiveLiveIndex] = useState(0);

  const [joinMode, setJoinMode] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [creatingAnim, setCreatingAnim] = useState(false);

  const joinInputRef = useRef<HTMLInputElement>(null);
  const createTimerRef = useRef<number | null>(null);

  const userId = profile?.id ?? '';
  const { data: summaries = [], isLoading: loading } = useQuery({
    queryKey: queryKeys.sessionSummaries(userId),
    queryFn: () => dataService.listSessionSummaries(userId),
    enabled: Boolean(profile),
  });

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

  const isMobile = viewport.width < MOBILE_BREAKPOINT_PX;
  const firstName = profile.display_name.split(' ')[0];
  const liveSessions = summaries
    .filter((s) => s.session.status !== 'completed')
    .sort(
      (a, b) => LIVE_STATUS_PRIORITY[a.session.status] - LIVE_STATUS_PRIORITY[b.session.status],
    );
  const completedSessions = summaries.filter((s) => s.session.status === 'completed');

  const safeLiveIndex = liveSessions.length > 0 ? activeLiveIndex % liveSessions.length : 0;
  const displayedLiveSessions = isMobile
    ? liveSessions.length > 0
      ? [liveSessions[safeLiveIndex]]
      : []
    : liveSessions;
  const extraLiveCount = Math.max(0, liveSessions.length - 1);

  const maxHistoryItems = !isMobile
    ? MAX_HOME_HISTORY
    : liveSessions.length > 0
      ? viewport.height < SHORT_MOBILE_HEIGHT_PX
        ? 0
        : viewport.height < TALL_MOBILE_HEIGHT_PX
          ? 1
          : 2
      : viewport.height < TINY_MOBILE_HEIGHT_PX
        ? 2
        : MAX_HOME_HISTORY;
  const visiblePastSessions = completedSessions.slice(0, maxHistoryItems);
  const isFirstVisit = !loading && summaries.length === 0;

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

  const joinSessionWithCode = async (targetCode: string) => {
    if (!targetCode || joining) return;
    setJoining(true);
    setJoinError(null);
    try {
      const sessionId = await dataService.joinSessionByCode(profile.id, targetCode);
      setJoinCode('');
      setJoinMode(false);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.sessionSummaries(profile.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.mySessions(profile.id) }),
      ]);
      navigate(`/sessions/${sessionId}`);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Code introuvable.');
    } finally {
      setJoining(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedJoinCode) return;
    await joinSessionWithCode(parsedJoinCode);
  };

  const handleQrDetected = (code: string) => {
    setQrScannerOpen(false);
    setJoinCode(code);
    setJoinMode(true);
    void joinSessionWithCode(code);
  };

  return (
    <div className="mx-auto my-auto flex w-full min-w-0 max-w-xl flex-col gap-4 py-2 md:gap-6 md:py-4">
      {/* En-tête éditorial sobre */}
      <header className="animate-home-enter space-y-1 md:space-y-1.5">
        <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
          {loading
            ? 'SYNCHRONISATION'
            : liveSessions.length > 0
              ? `EN DIRECT · ${liveSessions.length} SESSION${liveSessions.length > 1 ? 'S' : ''}`
              : 'PRÊT À LANCER'}
        </p>
        <h1 className="font-display text-[28px] leading-tight sm:text-4xl font-extrabold tracking-tight text-ink">
          Salut {firstName}
        </h1>
        {isFirstVisit && (
          <p className="max-w-md text-sm leading-relaxed text-ink-secondary">
            Lance un défi chronométré avec tes amis ou entre un code pour rejoindre une partie en
            cours.
          </p>
        )}
      </header>

      {loading ? (
        <div aria-label="Chargement des sessions" className="space-y-3">
          <div className="h-40 md:h-44 animate-pulse rounded-xl border border-hairline bg-surface" />
          <div className="h-12 animate-pulse rounded-lg border border-hairline bg-surface" />
        </div>
      ) : (
        <>
          {/* Session(s) active(s) — point focal unique (1 carte compacte sur mobile, liste complète sur desktop) */}
          {displayedLiveSessions.length > 0 && (
            <section
              className="animate-home-enter space-y-2 md:space-y-3"
              style={{ animationDelay: '45ms' }}
            >
              {displayedLiveSessions.map((summary) => {
                const {
                  session,
                  participants,
                  overallCompletionPct,
                  completedChallengesCount,
                  totalChallengeInstances,
                  activePhotoChallenges,
                  filledPhotoSlotsByChallenge,
                } = summary;
                const remaining = getSessionRemainingSeconds(session, nowMs);
                const elapsed = getSessionElapsedSeconds(session, nowMs);
                const isTimeRace = isTimeRaceSession(session);
                const hasLimit = hasSessionTimeLimit(session);
                const timePct = hasLimit ? Math.min(100, Math.max(0, Math.round((elapsed / Math.max(1, session.duration_seconds)) * 100))) : 0;
                const isLive = session.status === 'active';
                const isPaused = session.status === 'paused';

                const pendingPhotoSlot = isLive
                  ? (activePhotoChallenges
                      .map((c) => {
                        const slot = getCurrentPhotoSlot(session, c, nowMs);
                        const filledSlots = filledPhotoSlotsByChallenge[c.id] ?? [];
                        return filledSlots.includes(slot) ? null : slot;
                      })
                      .find((s): s is number => s !== null) ?? null)
                  : null;

                const statusLabel = isLive ? 'En cours' : isPaused ? 'En pause' : 'En attente';
                const statusColor = isLive
                  ? 'text-ink-secondary'
                  : isPaused
                    ? 'text-ink-muted'
                    : 'text-steel';
                const dotColor = isLive ? 'bg-sage' : isPaused ? 'bg-ink-muted' : 'bg-steel';

                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => navigate(`/sessions/${session.id}`)}
                    className="group w-full rounded-xl border border-hairline bg-surface p-4 md:p-5 text-left transition-colors hover:border-hairline-strong hover:bg-surface-elevated/60 active:scale-[0.995] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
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
                    <div className="mt-2.5 md:mt-3 flex items-baseline justify-between gap-3">
                      <h2 className="min-w-0 truncate font-display text-lg sm:text-xl font-bold tracking-tight text-ink">
                        {session.title}
                      </h2>
                      <p className="shrink-0 font-mono-num text-2xl sm:text-[32px] font-bold tracking-tight text-ink leading-none">
                        {formatClock(isTimeRace ? elapsed : remaining)}
                      </p>
                    </div>

                    {/* Jauge unifiée : avancement défis + repère temps écoulé */}
                    <div className="mt-3 md:mt-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ink-secondary">Avancement des défis</span>
                        <span className="font-mono-num font-bold text-sage">
                          {overallCompletionPct}%
                        </span>
                      </div>
                      <div className="relative h-1.5 w-full rounded-full bg-surface-elevated">
                        <div
                          className="h-full rounded-full bg-sage transition-all duration-500"
                          style={{ width: `${overallCompletionPct}%` }}
                        />
                        {session.status !== 'waiting' && hasLimit && (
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
                    <div className="mt-3 md:mt-4 flex items-center justify-between gap-2 border-t border-hairline pt-2.5 md:pt-3">
                      <div className="flex shrink-0 items-center gap-2">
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
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-surface-elevated px-2 py-1 text-xs font-medium text-ink">
                          <Camera className="h-3.5 w-3.5 text-ink-secondary" />
                          Photo H{pendingPhotoSlot} attendue
                        </span>
                      ) : (
                        <span className="truncate font-mono-num text-[11px] text-ink-muted">
                          {completedChallengesCount}/{totalChallengeInstances} défis validés
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {/* Sélecteur discret sur mobile si 2+ sessions en cours */}
              {isMobile && extraLiveCount > 0 && (
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <button
                    type="button"
                    onClick={() => navigate('/history')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink cursor-pointer"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-copper" aria-hidden="true" />
                    <span>
                      +{extraLiveCount} autre{extraLiveCount > 1 ? 's' : ''} en cours
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-ink-muted" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveLiveIndex((prev) => (prev + 1) % liveSessions.length)}
                    aria-label="Afficher la session en cours suivante"
                    className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface px-2 py-1 font-mono-num text-[11px] font-medium text-ink-secondary transition-colors hover:border-hairline-strong hover:text-ink active:scale-95 cursor-pointer"
                  >
                    <span>
                      {safeLiveIndex + 1}/{liveSessions.length}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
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
                  type="button"
                  onClick={() => setQrScannerOpen(true)}
                  disabled={joining}
                  aria-label="Scanner un QR code de session"
                  title="Scanner un QR code"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-copper disabled:opacity-40 cursor-pointer"
                >
                  <QrCode className="h-4 w-4" />
                </button>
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
                    creatingAnim ? 'animate-home-cta-pop opacity-90' : ''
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

          {/* Historique typographique adaptatif (sans scroll vertical sur mobile, 3 sessions max sur desktop) */}
          {completedSessions.length > 0 && (
            <section
              className={`animate-home-enter ${
                visiblePastSessions.length > 0
                  ? 'space-y-1.5 md:space-y-2 md:pt-1'
                  : 'border-t border-hairline pt-3'
              }`}
              style={{ animationDelay: liveSessions.length > 0 ? '135ms' : '90ms' }}
            >
              <div
                className={`flex items-center justify-between gap-2 ${
                  visiblePastSessions.length > 0 ? 'pb-0.5 md:pb-1' : ''
                }`}
              >
                <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Dernières sessions
                  {visiblePastSessions.length === 0 && (
                    <span className="ml-1.5 text-ink-secondary">· {completedSessions.length}</span>
                  )}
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

              {visiblePastSessions.length > 0 && (
                <div className="divide-y divide-hairline border-y border-hairline">
                  {visiblePastSessions.map((summary) => (
                    <button
                      key={summary.session.id}
                      type="button"
                      onClick={() => navigate(`/sessions/${summary.session.id}`)}
                      className="group flex w-full items-center justify-between gap-3 py-2.5 md:py-3.5 text-left transition-colors hover:bg-surface/60 px-2 rounded-md cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold text-ink transition-colors group-hover:text-copper">
                          {summary.session.title}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {formatShortDate(
                            summary.session.started_at || summary.session.created_at,
                          )}{' '}
                          · {summary.participants.length} joueur
                          {summary.participants.length > 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`font-mono-num text-sm font-bold ${
                            summary.overallCompletionPct >= 80 ? 'text-sage' : 'text-ink-secondary'
                          }`}
                        >
                          {summary.overallCompletionPct}%
                        </span>
                        <ChevronRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      <QrScannerModal
        mode="session"
        open={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
