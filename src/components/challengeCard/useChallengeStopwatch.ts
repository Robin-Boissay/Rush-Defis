import { useEffect, useRef, useState } from 'react';
import { playIntervalBeep } from '../../lib/alerts';
import { formatMinutesSeconds } from '../../lib/format';
import {
  getCurrentTimestampMs,
  getStopwatchElapsedSeconds,
  loadPersistedStopwatch,
  savePersistedStopwatch,
  type PersistedStopwatch,
} from '../../lib/stopwatch';
import { useWakeLock } from '../../lib/wakeLock';
import type { ChallengeStopwatchController } from './types';

interface UseChallengeStopwatchOptions {
  sessionId: string;
  challengeId: string;
  isTimer: boolean;
  disabled: boolean;
  busy: boolean;
  onSaveSeconds: (seconds: number, note: string) => Promise<void>;
}

export function useChallengeStopwatch({
  sessionId,
  challengeId,
  isTimer,
  disabled,
  busy,
  onSaveSeconds,
}: UseChallengeStopwatchOptions): ChallengeStopwatchController {
  // Persisted stopwatch state for timer challenges (gainage, chaise...)
  const [swState, setSwState] = useState<PersistedStopwatch>(() =>
    isTimer
      ? loadPersistedStopwatch(sessionId, challengeId)
      : { running: false, baseSeconds: 0, startedAtMs: null, intervalBeepSeconds: 30 },
  );
  const [swTickNowMs, setSwTickNowMs] = useState(() => Date.now());
  const [beepFlash, setBeepFlash] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const lastBeepedStepRef = useRef<number>(
    swState.intervalBeepSeconds > 0
      ? Math.floor(getStopwatchElapsedSeconds(swState, swTickNowMs) / swState.intervalBeepSeconds)
      : 0,
  );

  const swRunning = isTimer && swState.running;
  const swSeconds = isTimer ? getStopwatchElapsedSeconds(swState, swTickNowMs) : 0;

  // Empêcher la mise en veille de l'écran pendant qu'un chrono tourne
  const wakeLock = useWakeLock(swRunning);

  useEffect(() => {
    if (!isTimer && swState.running) {
      const stopped: PersistedStopwatch = {
        ...swState,
        running: false,
        baseSeconds: 0,
        startedAtMs: null,
      };
      setSwState(stopped);
      savePersistedStopwatch(sessionId, challengeId, stopped);
    }
  }, [challengeId, isTimer, sessionId, swState]);

  useEffect(() => {
    if (!swRunning) return;
    const id = setInterval(() => {
      const now = Date.now();
      setSwTickNowMs(now);

      if (swState.intervalBeepSeconds > 0) {
        const elapsed = getStopwatchElapsedSeconds(swState, now);
        const step = Math.floor(elapsed / swState.intervalBeepSeconds);
        if (step > lastBeepedStepRef.current && elapsed > 0) {
          lastBeepedStepRef.current = step;
          playIntervalBeep(elapsed % 60 === 0);
          setBeepFlash(true);
          setTimeout(() => setBeepFlash(false), 600);
        }
      }
    }, 250);
    return () => clearInterval(id);
  }, [swRunning, swState]);

  const updateStopwatch = (next: PersistedStopwatch, now = getCurrentTimestampMs()) => {
    setSwState(next);
    setSwTickNowMs(now);
    const elapsed = getStopwatchElapsedSeconds(next, now);
    lastBeepedStepRef.current =
      next.intervalBeepSeconds > 0 ? Math.floor(elapsed / next.intervalBeepSeconds) : 0;
    savePersistedStopwatch(sessionId, challengeId, next);
  };

  const handleToggle = () => {
    const now = getCurrentTimestampMs();
    if (swState.running) {
      const elapsed = getStopwatchElapsedSeconds(swState, now);
      updateStopwatch(
        {
          ...swState,
          running: false,
          baseSeconds: elapsed,
          startedAtMs: null,
        },
        now,
      );
    } else {
      updateStopwatch(
        {
          ...swState,
          running: true,
          startedAtMs: now,
        },
        now,
      );
    }
  };

  const handleReset = () => {
    updateStopwatch({
      ...swState,
      running: false,
      baseSeconds: 0,
      startedAtMs: null,
    });
  };

  const handleSave = async () => {
    const now = getCurrentTimestampMs();
    const toSave = getStopwatchElapsedSeconds(swState, now);
    if (toSave <= 0 || disabled || busy) return;
    updateStopwatch(
      {
        ...swState,
        running: false,
        baseSeconds: 0,
        startedAtMs: null,
      },
      now,
    );
    await onSaveSeconds(toSave, `Série chrono ${formatMinutesSeconds(toSave)}`);
  };

  const handleBeepIntervalChange = (intervalBeepSeconds: number) => {
    updateStopwatch({
      ...swState,
      intervalBeepSeconds,
    });
  };

  return {
    swState,
    swRunning,
    swSeconds,
    beepFlash,
    focusOpen,
    setFocusOpen,
    wakeLockActive: wakeLock.active,
    handleToggle,
    handleReset,
    handleSave,
    handleBeepIntervalChange,
  };
}
