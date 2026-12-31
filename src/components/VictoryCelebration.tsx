import { useEffect, useRef } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Crown,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { SessionBundle } from '../types';
import type { VictorySummary } from '../lib/stats';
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
  '#10b981', // emerald-500
  '#34d399', // emerald-400
  '#fbbf24', // amber-400
  '#f59e0b', // amber-500
  '#fde68a', // amber-200
  '#6ee7b7', // emerald-300
  '#f4f4f5', // zinc-100
];

const RANK_STYLES: Record<number, { badge: string; border: string; iconColor: string }> = {
  1: {
    badge: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
    border: 'border-amber-400/35 bg-amber-500/10',
    iconColor: 'text-amber-300',
  },
  2: {
    badge: 'bg-zinc-300/15 text-zinc-200 border-zinc-400/35',
    border: 'border-zinc-700/80 bg-zinc-900/75',
    iconColor: 'text-zinc-300',
  },
  3: {
    badge: 'bg-orange-400/15 text-orange-300 border-orange-400/35',
    border: 'border-zinc-800 bg-zinc-900/60',
    iconColor: 'text-orange-300',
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
  const modeLabel =
    session.mode === 'coop'
      ? 'Coopératif'
      : session.mode === 'competitive_teams'
        ? 'Compétitif Équipes'
        : 'Compétitif Solo';

  const podiumTitle =
    session.mode === 'coop'
      ? 'Meilleurs contributeurs'
      : summary.podiumKind === 'teams'
        ? 'Podium des équipes'
        : 'Podium final';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/88 p-4 backdrop-blur-md"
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

      {/* Éclats lumineux émeraude & or en arrière-plan */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute left-1/2 top-1/4 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="absolute left-1/2 top-1/3 h-56 w-56 -translate-x-1/3 rounded-full bg-amber-400/15 blur-3xl" />
      </div>

      <div
        className="relative z-10 w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl border border-emerald-400/40 bg-zinc-950/95 p-5 sm:p-6 shadow-2xl shadow-emerald-500/20"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Bouton discret fermer */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la célébration"
          className="absolute right-4 top-4 rounded-xl border border-zinc-800 bg-zinc-900/80 p-2 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100 transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* En-tête festif */}
        <div className="flex flex-col items-center text-center pt-1">
          <div className="relative mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-400/25 via-emerald-500/20 to-zinc-900 shadow-lg shadow-amber-500/15">
            <Trophy className="h-8 w-8 text-amber-300" />
            <Sparkles className="absolute -right-1.5 -top-1.5 h-5 w-5 text-emerald-300" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Session terminée · 100 %
          </span>

          <h2
            id="victory-celebration-title"
            className="mt-3 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-50"
          >
            Objectif 100 % atteint !
          </h2>

          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs text-zinc-400">
            <span className="font-semibold text-zinc-200">{session.title}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
              {session.mode === 'coop' ? (
                <Users className="h-3 w-3 text-emerald-400" />
              ) : (
                <Swords className="h-3 w-3 text-amber-300" />
              )}
              {modeLabel}
            </span>
          </div>
        </div>

        {/* Temps réalisé & Temps économisé */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/75 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
              <Clock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>Temps réalisé</span>
            </div>
            <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-zinc-100">
              {formatClock(summary.elapsedSeconds)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {formatHumanDuration(summary.elapsedSeconds)} sur {formatHumanDuration(session.duration_seconds)}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300/90">
              <Zap className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span>Temps économisé</span>
            </div>
            <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-emerald-300">
              {summary.savedSeconds > 0 ? formatClock(summary.savedSeconds) : '00:00:00'}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-200/75">
              {summary.savedSeconds > 0
                ? `${formatHumanDuration(summary.savedSeconds)} d’avance !`
                : 'Bouclé au bout du chrono'}
            </p>
          </div>
        </div>

        {/* Résumé objectifs & score global */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-zinc-300">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <strong className="font-mono-num text-zinc-100">
              {summary.completedInstances}/{summary.totalInstances}
            </strong>{' '}
            objectif{summary.totalInstances > 1 ? 's' : ''} validé
            {summary.completedInstances > 1 ? 's' : ''}
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
            <Award className="h-4 w-4 shrink-0" />
            <span className="font-mono-num">{summary.totalPoints} pts</span>
            <span className="text-[11px] font-normal text-zinc-400">
              {session.mode === 'coop' ? 'collectifs' : 'au total'}
            </span>
          </span>
        </div>

        {/* Podium / Score */}
        {summary.podium.length > 0 && (
          <div className="mt-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                {podiumTitle}
              </h3>
              {session.mode === 'coop' && (
                <span className="text-[11px] text-emerald-300 font-medium">Victoire d’équipe</span>
              )}
            </div>

            <div className="space-y-2">
              {summary.podium.map((entry) => {
                const style = RANK_STYLES[entry.rank] || RANK_STYLES[3];
                return (
                  <div
                    key={entry.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 ${style.border}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border font-mono-num text-xs font-bold ${style.badge}`}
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
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-zinc-700/80 bg-zinc-900 text-amber-300">
                          <Users className="h-4 w-4" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-100">{entry.name}</p>
                        <p className="text-[11px] text-zinc-400">
                          {summary.podiumKind === 'teams' && typeof entry.membersCount === 'number'
                            ? `${entry.membersCount} joueur${entry.membersCount > 1 ? 's' : ''} · ${entry.completionPct}%`
                            : `${entry.completionPct}% de complétion`}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-mono-num text-sm font-bold text-amber-300">
                        {entry.points} pts
                      </p>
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
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-5 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:from-emerald-400 hover:to-emerald-300 transition-all cursor-pointer"
          >
            <BarChart3 className="h-4 w-4" />
            Voir le bilan complet
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
