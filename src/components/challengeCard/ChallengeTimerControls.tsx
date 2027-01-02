import { Bell, Maximize2, Pause, Play, RotateCcw, Square, Sun, Undo2 } from 'lucide-react';
import type { Challenge, ProgressLog } from '../../types';
import { formatMinutesSeconds } from '../../lib/format';
import { STOPWATCH_BEEP_OPTIONS } from '../../lib/stopwatch';
import { StopwatchFocusModal } from '../StopwatchFocusModal';
import type { ChallengeStopwatchController } from './types';

interface ChallengeTimerControlsProps {
  challenge: Challenge;
  currentVal: number;
  effectiveTarget: number;
  busy: boolean;
  disabled: boolean;
  myLastLog: ProgressLog | undefined;
  stopwatch: ChallengeStopwatchController;
  onTriggerLog: (delta: number, note?: string | null) => Promise<void>;
  onUndo: (log: ProgressLog) => Promise<void>;
}

export function ChallengeTimerControls({
  challenge,
  currentVal,
  effectiveTarget,
  busy,
  disabled,
  myLastLog,
  stopwatch,
  onTriggerLog,
  onUndo,
}: ChallengeTimerControlsProps) {
  const {
    swState,
    swRunning,
    swSeconds,
    beepFlash,
    focusOpen,
    setFocusOpen,
    wakeLockActive,
    handleToggle,
    handleReset,
    handleSave,
    handleBeepIntervalChange,
  } = stopwatch;

  return (
    <div className="space-y-2.5">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
          beepFlash
            ? 'border-copper bg-copper-soft'
            : swRunning
              ? 'border-copper/50 bg-canvas'
              : 'border-hairline bg-canvas'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${swRunning ? 'bg-copper' : 'bg-ink-muted'}`} />
          <span
            className={`font-mono-num text-2xl font-bold tracking-tight ${
              swRunning ? 'text-copper' : 'text-ink'
            }`}
          >
            {formatMinutesSeconds(swSeconds)}
          </span>
          {swRunning && wakeLockActive && (
            <span
              className="inline-flex items-center gap-1 rounded bg-copper-soft px-1.5 py-0.5 text-[10px] font-medium text-copper"
              title="L’écran reste allumé pendant l’effort"
            >
              <Sun className="h-2.5 w-2.5" />
              Actif
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggle}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 font-display text-xs font-bold transition-colors cursor-pointer ${
              swRunning
                ? 'border border-copper/45 bg-copper-soft text-copper hover:bg-copper/20'
                : 'bg-ink text-canvas hover:opacity-90'
            }`}
          >
            {swRunning ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            {swRunning ? 'Pause' : swSeconds > 0 ? 'Reprendre' : 'Chrono'}
          </button>

          {swSeconds > 0 && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSave()}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-sage px-3 font-display text-xs font-bold text-canvas hover:opacity-90 cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" />
                Valider
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-elevated hover:text-ink cursor-pointer"
                title="Remettre à zéro"
                aria-label="Remettre à zéro"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setFocusOpen(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink cursor-pointer"
            title="Ouvrir en plein écran (Mode Focus)"
            aria-label={`Ouvrir le chrono plein écran pour ${challenge.title}`}
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <StopwatchFocusModal
        open={focusOpen}
        challengeTitle={challenge.title}
        currentSavedSeconds={currentVal}
        effectiveTargetSeconds={effectiveTarget}
        swSeconds={swSeconds}
        swRunning={swRunning}
        beepFlash={beepFlash}
        intervalBeepSeconds={swState.intervalBeepSeconds}
        wakeLockActive={wakeLockActive}
        busy={busy}
        disabled={disabled}
        onToggle={handleToggle}
        onSave={handleSave}
        onReset={handleReset}
        onBeepIntervalChange={handleBeepIntervalChange}
        onClose={() => setFocusOpen(false)}
      />

      {/* Intervalle bip + ajouts rapides */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5 text-ink-secondary">
          <Bell className="h-3 w-3 text-ink-muted" />
          <span>Bip :</span>
          <div className="inline-flex flex-wrap items-center gap-1">
            {STOPWATCH_BEEP_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleBeepIntervalChange(opt.value)}
                className={`rounded-md px-2 py-0.5 font-mono-num text-[11px] font-medium border transition-colors cursor-pointer ${
                  swState.intervalBeepSeconds === opt.value
                    ? 'border-copper/45 bg-copper-soft text-copper'
                    : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          {[30, 60, 120].map((sec) => (
            <button
              key={sec}
              type="button"
              disabled={busy}
              onClick={() => void onTriggerLog(sec)}
              className="h-8 rounded-md border border-hairline bg-canvas px-2.5 font-mono-num text-xs font-semibold text-ink-secondary hover:border-hairline-strong hover:text-ink cursor-pointer"
            >
              +{sec < 60 ? `${sec}s` : `${sec / 60}m`}
            </button>
          ))}
        </div>
        {myLastLog && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onUndo(myLastLog)}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-canvas px-2.5 text-xs text-ink-secondary hover:border-coral/40 hover:text-coral cursor-pointer"
          >
            <Undo2 className="h-3 w-3" />
            Annuler ({formatMinutesSeconds(myLastLog.delta_value)})
          </button>
        )}
      </div>
    </div>
  );
}
