import { useEffect, useState } from 'react';

let activeHolders = 0;
let sentinel: WakeLockSentinel | null = null;
let visibilityListenerAttached = false;
const subscribers = new Set<(active: boolean) => void>();

function notify() {
  const isActive = Boolean(sentinel && !sentinel.released);
  subscribers.forEach((cb) => cb(isActive));
}

export function isWakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator && Boolean(navigator.wakeLock);
}

async function acquireLock(): Promise<void> {
  if (!isWakeLockSupported() || activeHolders <= 0) return;
  if (sentinel && !sentinel.released) {
    notify();
    return;
  }
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return;
  }
  try {
    const requested = await navigator.wakeLock.request('screen');
    if (!requested) return;
    if (activeHolders <= 0) {
      await requested.release().catch(() => {});
      return;
    }
    sentinel = requested;
    sentinel.addEventListener('release', () => {
      if (sentinel === requested) {
        sentinel = null;
      }
      notify();
    });
    notify();
  } catch {
    // Certains navigateurs bloquent sans interaction utilisateur ou en mode économie d'énergie
    notify();
  }
}

async function releaseLock(): Promise<void> {
  if (!sentinel) return;
  const toRelease = sentinel;
  sentinel = null;
  try {
    await toRelease.release();
  } catch {
    // Déjà libéré
  }
  notify();
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && activeHolders > 0) {
    void acquireLock();
  }
}

function ensureVisibilityListener() {
  if (visibilityListenerAttached || typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', handleVisibilityChange);
  visibilityListenerAttached = true;
}

export function useWakeLock(enabled: boolean): { supported: boolean; active: boolean } {
  const supported = isWakeLockSupported();
  const [active, setActive] = useState(() => Boolean(sentinel && !sentinel.released));

  useEffect(() => {
    subscribers.add(setActive);
    return () => {
      subscribers.delete(setActive);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !supported) return;
    ensureVisibilityListener();
    activeHolders += 1;
    void acquireLock();

    return () => {
      activeHolders = Math.max(0, activeHolders - 1);
      if (activeHolders === 0) {
        void releaseLock();
      }
    };
  }, [enabled, supported]);

  return { supported, active: enabled && active };
}
