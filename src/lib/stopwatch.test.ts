import { describe, expect, it } from 'vitest';
import {
  createDefaultStopwatch,
  getStopwatchElapsedSeconds,
  makeStopwatchKey,
} from './stopwatch';

describe('stopwatch persistence helpers', () => {
  it('computes elapsed seconds accurately when paused and running', () => {
    const paused = {
      running: false,
      baseSeconds: 75,
      startedAtMs: null,
      intervalBeepSeconds: 30,
    };
    expect(getStopwatchElapsedSeconds(paused, 10_000)).toBe(75);

    const running = {
      running: true,
      baseSeconds: 45,
      startedAtMs: 1_000,
      intervalBeepSeconds: 30,
    };
    // 15.8s écoulées depuis startedAtMs -> 45 + 15 = 60s
    expect(getStopwatchElapsedSeconds(running, 16_800)).toBe(60);
  });

  it('creates sensible defaults and keys', () => {
    const def = createDefaultStopwatch();
    expect(def.running).toBe(false);
    expect(def.baseSeconds).toBe(0);
    expect(def.intervalBeepSeconds).toBe(30);
    expect(makeStopwatchKey('s1', 'c1')).toBe('s1:c1');
  });
});
