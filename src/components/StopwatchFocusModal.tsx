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
      className="fixed inset-0 z-50 flex flex-col justify-between bg-zinc-950/98 px-5 py-6 backdrop-blur-md"
    >
      {/* Top header */}
      <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            Mode Focus Chrono
          </p>
          <h2 className="truncate font-display text-lg sm:text-xl font-bold text-zinc-100">
            {challengeTitle}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le mode focus"
          className="rounded-xl border border-zinc-800 bg-zinc-900 p-2.5 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100 cursor-pointer shrink-0"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Center huge clock + progress ring */}
      <div className="mx-auto flex flex-col items-center justify-center gap-5 my-auto py-4">
        <div
          className={`relative flex items-center justify-center rounded-full p-2 transition-colors ${
            beepFlash ? 'bg-amber-500/15 ring-4 ring-amber-400/50' : ''
          }`}
        >
          <svg className="h-64 w-64 sm:h-72 sm:w-72 -rotate-90" viewBox="0 0 240 240">
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke="#27272a"
              strokeWidth="10"
            />
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke={progressPct >= 100 ? '#34d399' : swRunning ? '#10b981' : '#6366f1'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-300"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span
              className={`mb-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                swRunning
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : swSeconds > 0
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-zinc-900 text-zinc-400'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  swRunning ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                }`}
              />
              {swRunning ? 'En cours' : swSeconds > 0 ? 'En pause' : 'Prêt'}
            </span>

            <p className="font-mono-num text-6xl sm:text-7xl font-bold tracking-tight text-zinc-100">
              {formatMinutesSeconds(swSeconds)}
            </p>

            <p className="mt-2 font-mono-num text-xs text-zinc-400">
              Total avec série :{' '}
              <span className="font-semibold text-emerald-400">
                {formatChallengeValue('timer', projectedTotal, '')}
              </span>{' '}
              / {formatChallengeValue('timer', effectiveTargetSeconds, 'min')} ({progressPct}%)
            </p>
          </div>
        </div>

        {/* Status pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          {remainingAfterSeries > 0 ? (
            <span className="rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1 font-mono-num text-zinc-300">
              Reste {formatMinutesSeconds(remainingAfterSeries)} pour atteindre l’objectif
            </span>
          ) : (
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-300">
              Objectif atteint ! Valide quand tu veux
            </span>
          )}

          {swRunning && wakeLockActive && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-300">
              <Sun className="h-3 w-3" />
              Écran maintenu allumé
            </span>
          )}
        </div>

        {/* Interval beep selector */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-zinc-400">
          <Bell className="h-3.5 w-3.5 text-zinc-500" />
          <span>Bip :</span>
          {STOPWATCH_BEEP_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onBeepIntervalChange(opt.value)}
              className={`rounded-lg px-2.5 py-1 font-mono-num text-xs font-medium border transition-colors cursor-pointer ${
                intervalBeepSeconds === opt.value
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-500 hover:text-zinc-300'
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
            className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-4 text-base font-bold transition-all active:scale-[0.98] cursor-pointer disabled:opacity-40 ${
              swRunning
                ? 'border border-amber-500/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/25'
                : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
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
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-500 px-5 py-4 text-base font-bold text-white hover:bg-indigo-400 active:scale-[0.98] transition-all disabled:opacity-40 cursor-pointer"
          >
            <Square className="h-4 w-4 fill-current" />
            Valider
          </button>
        </div>

        <div className="flex items-center justify-between text-xs text-zinc-500">
          <button
            type="button"
            disabled={swSeconds <= 0}
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-zinc-400 hover:text-zinc-200 disabled:opacity-35 cursor-pointer"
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
