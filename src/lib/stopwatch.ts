export interface PersistedStopwatch {
  running: boolean;
  baseSeconds: number;
  startedAtMs: number | null;
  intervalBeepSeconds: number; // 0 = désactivé, sinon ex. 15, 30, 60
}

const STOPWATCH_STORAGE_KEY = 'rush_defis_stopwatches_v1';
const DEFAULT_INTERVAL_BEEP_SECONDS = 30;

export const STOPWATCH_BEEP_OPTIONS = [
  { value: 0, label: 'Off' },
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 60, label: '1m' },
] as const;

export function makeStopwatchKey(sessionId: string, challengeId: string): string {
  return `${sessionId}:${challengeId}`;
}

export function createDefaultStopwatch(
  intervalBeepSeconds = DEFAULT_INTERVAL_BEEP_SECONDS,
): PersistedStopwatch {
  return {
    running: false,
    baseSeconds: 0,
    startedAtMs: null,
    intervalBeepSeconds,
  };
}

export function getCurrentTimestampMs(): number {
  return Date.now();
}

export function getStopwatchElapsedSeconds(
  state: PersistedStopwatch,
  nowMs = Date.now(),
): number {
  const base = Math.max(0, Number.isFinite(state.baseSeconds) ? state.baseSeconds : 0);
  if (!state.running || state.startedAtMs === null) {
    return Math.floor(base);
  }
  const extra = Math.max(0, (nowMs - state.startedAtMs) / 1000);
  return Math.floor(base + extra);
}

function readAllStopwatches(): Record<string, PersistedStopwatch> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(STOPWATCH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<PersistedStopwatch>>;
    if (!parsed || typeof parsed !== 'object') return {};
    const sanitized: Record<string, PersistedStopwatch> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!v || typeof v !== 'object') continue;
      sanitized[k] = {
        running: Boolean(v.running && typeof v.startedAtMs === 'number'),
        baseSeconds: typeof v.baseSeconds === 'number' && v.baseSeconds >= 0 ? v.baseSeconds : 0,
        startedAtMs: typeof v.startedAtMs === 'number' ? v.startedAtMs : null,
        intervalBeepSeconds:
          typeof v.intervalBeepSeconds === 'number' && v.intervalBeepSeconds >= 0
            ? v.intervalBeepSeconds
            : DEFAULT_INTERVAL_BEEP_SECONDS,
      };
    }
    return sanitized;
  } catch {
    return {};
  }
}

function writeAllStopwatches(map: Record<string, PersistedStopwatch>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STOPWATCH_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('rush-defis-stopwatch-update'));
  } catch {
    // Quota ou stockage indisponible : ignorer silencieusement
  }
}

export function loadPersistedStopwatch(
  sessionId: string,
  challengeId: string,
): PersistedStopwatch {
  const all = readAllStopwatches();
  return all[makeStopwatchKey(sessionId, challengeId)] || createDefaultStopwatch();
}

export function savePersistedStopwatch(
  sessionId: string,
  challengeId: string,
  state: PersistedStopwatch,
): void {
  const all = readAllStopwatches();
  const key = makeStopwatchKey(sessionId, challengeId);
  if (
    !state.running &&
    state.baseSeconds <= 0 &&
    state.intervalBeepSeconds === DEFAULT_INTERVAL_BEEP_SECONDS
  ) {
    delete all[key];
  } else {
    all[key] = state;
  }
  writeAllStopwatches(all);
}

export function hasAnyRunningStopwatch(sessionId: string): boolean {
  const all = readAllStopwatches();
  const prefix = `${sessionId}:`;
  return Object.entries(all).some(([k, v]) => k.startsWith(prefix) && v.running);
}

export function clearSessionStopwatches(sessionId: string): void {
  const all = readAllStopwatches();
  const prefix = `${sessionId}:`;
  let changed = false;
  for (const key of Object.keys(all)) {
    if (key.startsWith(prefix)) {
      delete all[key];
      changed = true;
    }
  }
  if (changed) writeAllStopwatches(all);
}
