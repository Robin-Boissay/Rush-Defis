import { useEffect, useRef } from 'react';
import { Flame, Sparkles, Trophy } from 'lucide-react';

export interface CelebrationEvent {
  id: number;
  kind: 'challenge' | 'record' | 'session';
  title: string;
  subtitle?: string;
}

interface CelebrationOverlayProps {
  event: CelebrationEvent | null;
  onDismiss: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  life: number;
  maxLife: number;
}

const PALETTES: Record<CelebrationEvent['kind'], string[]> = {
  challenge: ['#6bbf8e', '#88a4c7', '#f3efe7', '#a19e97'],
  record: ['#e09145', '#f3efe7', '#6bbf8e', '#88a4c7'],
  session: ['#6bbf8e', '#e09145', '#88a4c7', '#f3efe7', '#e26d5c'],
};

export function CelebrationOverlay({ event, onDismiss }: CelebrationOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!event) return;
    const dismissTimer = setTimeout(onDismiss, event.kind === 'session' ? 5000 : 3800);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      return () => clearTimeout(dismissTimer);
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => clearTimeout(dismissTimer);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return () => clearTimeout(dismissTimer);
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = PALETTES[event.kind];
    const count = event.kind === 'session' ? 110 : event.kind === 'record' ? 75 : 55;
    const particles: Particle[] = [];

    const spawnBurst = (originX: number, originY: number, burstCount: number) => {
      for (let i = 0; i < burstCount; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed = 4 + Math.random() * (event.kind === 'session' ? 10 : 7.5);
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2,
          size: 5 + Math.random() * 5,
          color: palette[i % palette.length],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.22,
          life: 0,
          maxLife: 75 + Math.random() * 45,
        });
      }
    };

    if (event.kind === 'session') {
      spawnBurst(width * 0.25, height * 0.45, Math.floor(count / 2));
      spawnBurst(width * 0.75, height * 0.45, Math.ceil(count / 2));
    } else {
      spawnBurst(width * 0.5, height * 0.35, count);
    }

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      let alive = 0;
      for (const p of particles) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        alive += 1;
        p.vy += 0.18; // gravité légère
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;

        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, (p.size * 2) / 3);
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
      clearTimeout(dismissTimer);
      cancelAnimationFrame(rafId);
    };
  }, [event, onDismiss]);

  if (!event) return null;

  const Icon =
    event.kind === 'session' ? Trophy : event.kind === 'record' ? Flame : Sparkles;

  const badgeStyle =
    event.kind === 'session'
      ? 'border-copper/45 bg-surface-elevated text-ink'
      : event.kind === 'record'
        ? 'border-copper/45 bg-surface-elevated text-ink'
        : 'border-sage/35 bg-surface-elevated text-ink';

  const iconStyle =
    event.kind === 'session'
      ? 'border border-copper/35 bg-copper-soft text-copper'
      : event.kind === 'record'
        ? 'border border-copper/35 bg-copper-soft text-copper'
        : 'border border-sage/35 bg-sage-soft text-sage';

  return (
    <>
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-50 h-full w-full"
        aria-hidden="true"
      />
      <div className="pointer-events-none fixed top-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-3 rounded-xl border px-4 py-3 shadow-2xl transition-all ${badgeStyle}`}
        >
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconStyle}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-ink leading-tight">
              {event.title}
            </p>
            {event.subtitle && (
              <p className="mt-0.5 text-xs text-ink-secondary truncate">{event.subtitle}</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
