import { useEffect } from 'react';
import { Bell, Pause, Play, RotateCcw, Square, Sun, X } from 'lucide-react';
import { formatChallengeValue, formatMinutesSeconds } from '../lib/format';
import { STOPWATCH_BEEP_OPTIONS } from '../lib/stopwatch';

interface StopwatchFocusModalProps {
  open: boolean;
  challengeTitle: string;
  currentSavedSeconds: number;
  effectiveTargetSeconds: number;
  swSeconds: number;
  swRunning: boolean;
  beepFlash: boolean;
  intervalBeepSeconds: number;
  wakeLockActive: boolean;
  busy: boolean;
  disabled: boolean;
  onToggle: () => void;
  onSave: () => Promise<void>;
  onReset: () => void;
  onBeepIntervalChange: (seconds: number) => void;
  onClose: () => void;
}

export function StopwatchFocusModal({
  open,
  challengeTitle,
  currentSavedSeconds,
  effectiveTargetSeconds,
  swSeconds,
  swRunning,
  beepFlash,
  intervalBeepSeconds,
  wakeLockActive,
  busy,
  disabled,
  onToggle,
  onSave,
  onReset,
  onBeepIntervalChange,
  onClose,
}: StopwatchFocusModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault();
        onToggle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, onToggle]);

  if (!open) return null;

  const projectedTotal = currentSavedSeconds + swSeconds;
  const remainingAfterSeries = Math.max(0, effectiveTargetSeconds - projectedTotal);
  const progressRatio =
    effectiveTargetSeconds > 0 ? Math.min(1, projectedTotal / effectiveTargetSeconds) : 0;
  const progressPct = Math.round(progressRatio * 100);

  // Anneau SVG (circonférence = 2πr)
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Chrono plein écran — ${challengeTitle}`}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-canvas px-5 py-6"
    >
      {/* Top header */}
      <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Mode Focus Chrono
          </p>
          <h2 className="truncate font-display text-lg sm:text-xl font-bold tracking-tight text-ink">
            {challengeTitle}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le mode focus"
          className="rounded-lg border border-hairline-strong bg-surface p-2.5 text-ink-secondary hover:bg-surface-elevated hover:text-ink transition-colors cursor-pointer shrink-0"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Center huge clock + progress ring */}
      <div className="mx-auto flex flex-col items-center justify-center gap-5 my-auto py-4">
        <div
          className={`relative flex items-center justify-center rounded-full p-2 transition-colors ${
            beepFlash ? 'bg-copper-soft ring-4 ring-copper/45' : ''
          }`}
        >
          <svg className="h-64 w-64 sm:h-72 sm:w-72 -rotate-90" viewBox="0 0 240 240">
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke="var(--color-surface-elevated)"
              strokeWidth="10"
            />
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke={
                progressPct >= 100
                  ? 'var(--color-sage)'
                  : swRunning
                    ? 'var(--color-copper)'
                    : 'var(--color-steel)'
              }
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-300"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span
              className={`mb-2 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono-num text-[11px] font-semibold ${
                swRunning
                  ? 'border-copper/45 bg-copper-soft text-copper'
                  : swSeconds > 0
                    ? 'border-steel/35 bg-steel-soft text-steel'
                    : 'border-hairline bg-surface text-ink-muted'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  swRunning ? 'bg-copper' : 'bg-ink-muted'
                }`}
              />
              {swRunning ? 'En cours' : swSeconds > 0 ? 'En pause' : 'Prêt'}
            </span>

            <p
              className={`font-mono-num text-6xl sm:text-7xl font-bold tracking-tight ${
                swRunning ? 'text-copper' : 'text-ink'
              }`}
            >
              {formatMinutesSeconds(swSeconds)}
            </p>

            <p className="mt-2 font-mono-num text-xs text-ink-secondary">
              Total avec série :{' '}
              <span className="font-semibold text-sage">
                {formatChallengeValue('timer', projectedTotal, '')}
              </span>{' '}
              / {formatChallengeValue('timer', effectiveTargetSeconds, 'min')} ({progressPct}%)
            </p>
          </div>
        </div>

        {/* Status pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          {remainingAfterSeries > 0 ? (
            <span className="rounded-md border border-hairline bg-surface px-3 py-1 font-mono-num text-ink-secondary">
              Reste {formatMinutesSeconds(remainingAfterSeries)} pour atteindre l’objectif
            </span>
          ) : (
            <span className="rounded-md border border-sage/35 bg-sage-soft px-3 py-1 font-semibold text-sage">
              Objectif atteint ! Valide quand tu veux
            </span>
          )}

          {swRunning && wakeLockActive && (
            <span className="inline-flex items-center gap-1 rounded-md border border-copper/35 bg-copper-soft px-2.5 py-1 text-[11px] font-medium text-copper">
              <Sun className="h-3 w-3" />
              Écran maintenu allumé
            </span>
          )}
        </div>

        {/* Interval beep selector */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-ink-secondary">
          <Bell className="h-3.5 w-3.5 text-ink-muted" />
          <span>Bip :</span>
          {STOPWATCH_BEEP_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onBeepIntervalChange(opt.value)}
              className={`rounded-md px-2.5 py-1 font-mono-num text-xs font-medium border transition-colors cursor-pointer ${
                intervalBeepSeconds === opt.value
                  ? 'border-copper/45 bg-copper-soft text-copper'
                  : 'border-hairline bg-surface text-ink-muted hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom huge touch controls */}
      <div className="mx-auto flex w-full max-w-md flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={onToggle}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-4 font-display text-base font-bold transition-all active:scale-[0.98] cursor-pointer disabled:opacity-40 ${
              swRunning
                ? 'border border-copper/45 bg-copper-soft text-copper hover:bg-copper/20'
                : 'bg-ink text-canvas hover:bg-white'
            }`}
          >
            {swRunning ? (
              <>
                <Pause className="h-5 w-5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-5 w-5 fill-current" />
                {swSeconds > 0 ? 'Reprendre' : 'Démarrer'}
              </>
            )}
          </button>

          <button
            type="button"
            disabled={disabled || busy || swSeconds <= 0}
            onClick={() => {
              void onSave().then(() => onClose());
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-sage px-5 py-4 font-display text-base font-bold text-canvas hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-40 cursor-pointer"
          >
            <Square className="h-4 w-4 fill-current" />
            Valider
          </button>
        </div>

        <div className="flex items-center justify-between text-xs text-ink-muted">
          <button
            type="button"
            disabled={swSeconds <= 0}
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2 text-ink-secondary hover:bg-surface-elevated hover:text-ink disabled:opacity-35 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Remettre à zéro
          </button>
          <span className="hidden sm:inline">Espace : Pause/Reprise · Échap : Réduire</span>
        </div>
      </div>
    </div>
  );
}
