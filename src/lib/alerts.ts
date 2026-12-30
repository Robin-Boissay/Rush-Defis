export interface AlertPreferences {
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  notificationsEnabled: boolean;
}

const ALERT_PREFS_KEY = 'rush_defis_alert_prefs_v1';

const DEFAULT_PREFS: AlertPreferences = {
  soundEnabled: true,
  vibrationEnabled: true,
  notificationsEnabled: false,
};

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  frequency: number,
  durationSec: number,
  delaySec = 0,
  volume = 0.14,
  type: OscillatorType = 'sine',
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const startAt = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.02);
  } catch {
    // Web Audio bloqué avant geste utilisateur
  }
}

export function loadAlertPreferences(): AlertPreferences {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(ALERT_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<AlertPreferences>;
    return {
      soundEnabled: parsed.soundEnabled ?? DEFAULT_PREFS.soundEnabled,
      vibrationEnabled: parsed.vibrationEnabled ?? DEFAULT_PREFS.vibrationEnabled,
      notificationsEnabled: parsed.notificationsEnabled ?? DEFAULT_PREFS.notificationsEnabled,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveAlertPreferences(prefs: AlertPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ALERT_PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent('rush-defis-alert-prefs-update'));
  } catch {
    // Ignorer
  }
}

export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function triggerVibration(pattern: number | number[], prefs = loadAlertPreferences()): void {
  if (!prefs.vibrationEnabled || !isVibrationSupported()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignorer
  }
}

export function playIntervalBeep(isMinuteMark = false, prefs = loadAlertPreferences()): void {
  if (prefs.soundEnabled) {
    if (isMinuteMark) {
      playTone(880, 0.11, 0, 0.16, 'triangle');
      playTone(1174.66, 0.16, 0.13, 0.18, 'triangle');
    } else {
      playTone(880, 0.12, 0, 0.14, 'sine');
    }
  }
  triggerVibration(isMinuteMark ? [70, 50, 90] : 60, prefs);
}

export function playPhotoSlotAlert(prefs = loadAlertPreferences()): void {
  if (prefs.soundEnabled) {
    playTone(587.33, 0.14, 0, 0.16, 'sine');
    playTone(880, 0.22, 0.15, 0.18, 'sine');
  }
  triggerVibration([150, 80, 150], prefs);
}

export function playCountdownFinishedAlert(prefs = loadAlertPreferences()): void {
  if (prefs.soundEnabled) {
    playTone(523.25, 0.16, 0, 0.18, 'triangle');
    playTone(659.25, 0.16, 0.17, 0.18, 'triangle');
    playTone(783.99, 0.18, 0.34, 0.18, 'triangle');
    playTone(1046.5, 0.35, 0.52, 0.2, 'triangle');
  }
  triggerVibration([250, 100, 250, 100, 400], prefs);
}

export function playCelebrationAlert(major = false, prefs = loadAlertPreferences()): void {
  if (prefs.soundEnabled) {
    playTone(523.25, 0.1, 0, 0.13, 'sine');
    playTone(659.25, 0.1, 0.09, 0.13, 'sine');
    playTone(783.99, 0.14, 0.18, 0.15, 'sine');
    if (major) {
      playTone(1046.5, 0.28, 0.28, 0.18, 'triangle');
    }
  }
  triggerVibration(major ? [90, 50, 120, 50, 180] : [60, 40, 90], prefs);
}

export async function sendPwaNotification(
  title: string,
  body: string,
  tag?: string,
  prefs = loadAlertPreferences(),
): Promise<void> {
  if (!prefs.notificationsEnabled || !isNotificationSupported()) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.svg',
    badge: '/pwa-192x192.svg',
    tag,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fallback sur Notification standard
  }

  try {
    new Notification(title, options);
  } catch {
    // Ignorer si bloqué
  }
}
