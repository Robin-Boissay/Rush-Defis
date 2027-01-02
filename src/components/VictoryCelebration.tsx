import { useEffect, useRef } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Crown,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { SessionBundle } from '../types';
import {
  computeCoopContributionShares,
  computeStandings,
  formatRaceDelta,
  formatRaceTime,
  hasSessionTimeLimit,
  isTimeRaceSession,
  type VictorySummary,
} from '../lib/stats';
import { formatClock, formatHumanDuration } from '../lib/format';
import { Avatar } from './Avatar';

interface VictoryCelebrationProps {
  open: boolean;
  bundle: SessionBundle;
  summary: VictorySummary;
  onViewRecap: () => void;
  onClose: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  shape: 'ribbon' | 'circle';
  color: string;
  rotation: number;
  vr: number;
  wobble: number;
  wobbleSpeed: number;
  life: number;
  maxLife: number;
}

const VICTORY_PALETTE = [
  '#6bbf8e', // sage
  '#e09145', // copper
  '#88a4c7', // steel
  '#f3efe7', // ink
  '#a19e97', // ink-secondary
];

const RANK_STYLES: Record<number, { badge: string; border: string; iconColor: string }> = {
  1: {
    badge: 'bg-copper-soft text-copper border-copper/45',
    border: 'border-copper/45 bg-canvas',
    iconColor: 'text-copper',
  },
  2: {
    badge: 'bg-surface-elevated text-ink border-hairline-strong',
    border: 'border-hairline-strong bg-canvas',
    iconColor: 'text-ink',
  },
  3: {
    badge: 'bg-surface text-ink-secondary border-hairline',
    border: 'border-hairline bg-canvas',
    iconColor: 'text-ink-secondary',
  },
};

export function VictoryCelebration({
  open,
  bundle,
  summary,
  onViewRecap,
  onClose,
}: VictoryCelebrationProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Fermeture au clavier (Échap)
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Animation de confettis / particules en Canvas HTML5 (respecte prefers-reduced-motion)
  useEffect(() => {
    if (!open) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: ConfettiParticle[] = [];

    const spawnBurst = (
      originX: number,
      originY: number,
      count: number,
      spreadRad: number,
      baseAngle: number,
      minSpeed: number,
      maxSpeed: number,
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * spreadRad;
        const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 5 + Math.random() * 6,
          aspect: 0.45 + Math.random() * 0.45,
          shape: i % 5 === 0 ? 'circle' : 'ribbon',
          color: VICTORY_PALETTE[Math.floor(Math.random() * VICTORY_PALETTE.length)],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.24,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 0.06 + Math.random() * 0.09,
          life: 0,
          maxLife: 110 + Math.random() * 75,
        });
      }
    };

    const spawnTopShower = (count: number) => {
      for (let i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * width,
          y: -12 - Math.random() * 80,
          vx: (Math.random() - 0.5) * 2.2,
          vy: 1.8 + Math.random() * 3.2,
          size: 4.5 + Math.random() * 5.5,
          aspect: 0.5 + Math.random() * 0.4,
          shape: i % 4 === 0 ? 'circle' : 'ribbon',
          color: VICTORY_PALETTE[Math.floor(Math.random() * VICTORY_PALETTE.length)],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.18,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 0.05 + Math.random() * 0.08,
          life: 0,
          maxLife: 130 + Math.random() * 90,
        });
      }
    };

    // Salve initiale (canons gauche & droite + pluie dorée)
    spawnBurst(width * 0.15, height * 0.58, 52, 1.05, -Math.PI / 3, 6.5, 13);
    spawnBurst(width * 0.85, height * 0.58, 52, 1.05, (-2 * Math.PI) / 3, 6.5, 13);
    spawnTopShower(45);

    // Deuxième salve légère pour prolonger l'effet victoire
    const secondWaveTimer = window.setTimeout(() => {
      spawnBurst(width * 0.5, height * 0.32, 60, Math.PI * 1.4, -Math.PI / 2, 4.5, 10.5);
      spawnTopShower(35);
    }, 650);

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      let alive = 0;

      for (const p of particles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        alive += 1;

        p.wobble += p.wobbleSpeed;
        p.vy += 0.15;
        p.vx *= 0.992;
        p.x += p.vx + Math.sin(p.wobble) * 0.65;
        p.y += p.vy;
        p.rotation += p.vr;

        const fadeStart = p.maxLife * 0.68;
        const alpha =
          p.life < fadeStart ? 1 : Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart));

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const flutter = 0.45 + Math.abs(Math.cos(p.wobble)) * 0.55;
          ctx.fillRect(-p.size / 2, (-p.size * p.aspect * flutter) / 2, p.size, p.size * p.aspect * flutter);
        }
        ctx.restore();
      }

      if (alive > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(secondWaveTimer);
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(rafId);
    };
  }, [open]);

  if (!open) return null;

  const { session } = bundle;
  const isCoop = session.mode === 'coop';
  const isTimeRace = isTimeRaceSession(session);
  const hasTimeLimit = hasSessionTimeLimit(session);
  const coopStandings = isCoop ? computeStandings(bundle) : null;
  const coopShares = coopStandings
    ? computeCoopContributionShares(coopStandings.participants)
    : null;
  const totalCoopActions = coopStandings
    ? coopStandings.participants.reduce((acc, p) => acc + p.actionsCount, 0)
    : 0;
  const leaderFinishSec =
    isTimeRace && typeof summary.podium[0]?.finishElapsedSeconds === 'number'
      ? summary.podium[0].finishElapsedSeconds
      : null;

  const modeLabel = isCoop
    ? 'Coopératif'
    : session.mode === 'competitive_teams'
      ? 'Compétitif Équipes'
      : isTimeRace
        ? 'Solo · Au chrono'
        : 'Compétitif Solo';

  const podiumTitle = isCoop
    ? 'Meilleurs contributeurs'
    : isTimeRace
      ? 'Podium au chrono'
      : summary.podiumKind === 'teams'
        ? 'Podium des équipes'
        : 'Podium final';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-celebration-title"
      onClick={onClose}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-xl border border-hairline-strong bg-surface p-5 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Bouton discret fermer */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la célébration"
          className="absolute right-4 top-4 rounded-lg border border-hairline bg-canvas p-2 text-ink-secondary hover:border-hairline-strong hover:text-ink transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* En-tête festif */}
        <div className="flex flex-col items-center text-center pt-1">
          <div className="relative mb-3 flex h-14 w-14 items-center justify-center rounded-xl border border-copper/45 bg-copper-soft">
            <Trophy className="h-7 w-7 text-copper" />
            <Sparkles className="absolute -right-1.5 -top-1.5 h-4 w-4 text-sage" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-md border border-sage/35 bg-sage-soft px-3 py-1 font-mono-num text-[11px] font-bold uppercase tracking-[0.12em] text-sage">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Session terminée · 100 %
          </span>

          <h2
            id="victory-celebration-title"
            className="mt-3 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-ink"
          >
            {isTimeRace ? 'Course terminée !' : 'Objectif 100 % atteint !'}
          </h2>

          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs text-ink-secondary">
            <span className="font-semibold text-ink">{session.title}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 rounded-md bg-canvas border border-hairline px-2 py-0.5 text-[11px] text-ink-secondary">
              {isCoop ? (
                <Users className="h-3 w-3 text-sage" />
              ) : isTimeRace ? (
                <Timer className="h-3 w-3 text-sage" />
              ) : (
                <Swords className="h-3 w-3 text-copper" />
              )}
              {modeLabel}
            </span>
          </div>
        </div>

        {/* Temps réalisé & Temps économisé (ou Meilleur chrono si course sans limite) */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-hairline bg-canvas p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
              <Clock className="h-3.5 w-3.5 text-sage shrink-0" />
              <span>{isTimeRace ? 'Durée totale' : 'Temps réalisé'}</span>
            </div>
            <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-ink">
              {formatClock(summary.elapsedSeconds)}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {hasTimeLimit
                ? `${formatHumanDuration(summary.elapsedSeconds)} sur ${formatHumanDuration(session.duration_seconds)}`
                : 'Chrono libre'}
            </p>
          </div>

          {isTimeRace && !hasTimeLimit ? (
            <div className="rounded-xl border border-sage/35 bg-sage-soft/50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-sage">
                <Timer className="h-3.5 w-3.5 text-copper shrink-0" />
                <span>Meilleur chrono</span>
              </div>
              <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-sage">
                {leaderFinishSec !== null ? formatRaceTime(leaderFinishSec) : '—'}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-ink-secondary">
                {summary.podium[0]?.name ?? 'Vainqueur'}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-sage/35 bg-sage-soft/50 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-sage">
                <Zap className="h-3.5 w-3.5 text-copper shrink-0" />
                <span>Temps économisé</span>
              </div>
              <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-sage">
                {summary.savedSeconds > 0 ? formatClock(summary.savedSeconds) : '00:00:00'}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-secondary">
                {summary.savedSeconds > 0
                  ? `${formatHumanDuration(summary.savedSeconds)} d’avance !`
                  : 'Bouclé au bout du chrono'}
              </p>
            </div>
          )}
        </div>

        {/* Résumé objectifs & score global */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-canvas px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <CheckCircle2 className="h-4 w-4 text-sage shrink-0" />
            <strong className="font-mono-num text-ink">
              {summary.completedInstances}/{summary.totalInstances}
            </strong>{' '}
            objectif{summary.totalInstances > 1 ? 's' : ''} validé
            {summary.completedInstances > 1 ? 's' : ''}
          </span>
          {isCoop ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-sage">
              <Users className="h-4 w-4 shrink-0" />
              <span className="font-mono-num">
                {totalCoopActions} action{totalCoopActions > 1 ? 's' : ''}
              </span>
              <span className="text-[11px] font-normal text-ink-secondary">en équipe</span>
            </span>
          ) : isTimeRace ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-sage">
              <Timer className="h-4 w-4 shrink-0" />
              <span className="font-mono-num">
                {leaderFinishSec !== null ? formatRaceTime(leaderFinishSec) : 'Course bouclée'}
              </span>
              <span className="text-[11px] font-normal text-ink-secondary">vainqueur</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-copper">
              <Award className="h-4 w-4 shrink-0" />
              <span className="font-mono-num">{summary.totalPoints} pts</span>
              <span className="text-[11px] font-normal text-ink-secondary">au total</span>
            </span>
          )}
        </div>

        {/* Podium / Score */}
        {summary.podium.length > 0 && (
          <div className="mt-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                {podiumTitle}
              </h3>
              {isCoop && (
                <span className="text-[11px] text-sage font-medium">Victoire d’équipe</span>
              )}
            </div>

            <div className="space-y-2">
              {summary.podium.map((entry) => {
                const style = RANK_STYLES[entry.rank] || RANK_STYLES[3];
                const coopEntry = coopShares?.get(entry.id);
                const finishSec =
                  isTimeRace && typeof entry.finishElapsedSeconds === 'number'
                    ? entry.finishElapsedSeconds
                    : null;
                const deltaSec =
                  finishSec !== null && leaderFinishSec !== null
                    ? finishSec - leaderFinishSec
                    : null;
                return (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 ${style.border}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono-num text-xs font-bold ${style.badge}`}
                      >
                        {entry.rank === 1 ? (
                          <Crown className={`h-3.5 w-3.5 ${style.iconColor}`} />
                        ) : (
                          `#${entry.rank}`
                        )}
                      </span>

                      {summary.podiumKind === 'participants' ? (
                        <Avatar name={entry.name} src={entry.avatarUrl} size="sm" />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline-strong bg-canvas text-copper">
                          <Users className="h-4 w-4" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{entry.name}</p>
                        <p className="truncate text-[11px] text-ink-secondary">
                          {isCoop
                            ? (coopEntry?.volumeLabel ?? 'Aucune action')
                            : isTimeRace
                              ? entry.rank === 1
                                ? 'Meilleur chrono'
                                : deltaSec !== null
                                  ? formatRaceDelta(deltaSec)
                                  : `${entry.completionPct}% complété`
                              : summary.podiumKind === 'teams' &&
                                  typeof entry.membersCount === 'number'
                                ? `${entry.membersCount} joueur${entry.membersCount > 1 ? 's' : ''} · ${entry.completionPct}%`
                                : `${entry.completionPct}% de complétion`}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {isCoop ? (
                        <>
                          <p className="font-mono-num text-sm font-bold text-sage">
                            {coopEntry?.sharePct ?? 0}%
                          </p>
                          <p className="text-[10px] text-ink-muted">de l’effort</p>
                        </>
                      ) : isTimeRace ? (
                        <p className="font-mono-num text-sm font-bold text-sage">
                          {finishSec !== null ? formatRaceTime(finishSec) : `${entry.completionPct}%`}
                        </p>
                      ) : (
                        <p className="font-mono-num text-sm font-bold text-copper">
                          {entry.points} pts
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={onViewRecap}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-5 py-3.5 font-display text-sm font-bold text-canvas hover:bg-white transition-colors cursor-pointer"
          >
            <BarChart3 className="h-4 w-4" />
            Voir le bilan complet
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg py-2 text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
