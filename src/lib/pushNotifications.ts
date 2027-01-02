import { isSupabaseConfigured, supabase } from './supabase';

export const DEMO_PUSH_STORAGE_KEY = 'rush_defis_demo_push_sub_v1';

export interface WebPushStatus {
  supported: boolean;
  configured: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
}

export type TestPushResult = 'shown' | 'simulated';

/**
 * Convertit une clé publique VAPID encodée en Base64URL en Uint8Array
 * compatible avec `PushManager.subscribe({ applicationServerKey })`.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const trimmed = base64String.trim();
  if (!trimmed) {
    return new Uint8Array(new ArrayBuffer(0));
  }

  const padding = '='.repeat((4 - (trimmed.length % 4)) % 4);
  const base64 = (trimmed + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function getVapidPublicKey(): string | null {
  const raw = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

export function isWebPushConfigured(): boolean {
  return Boolean(getVapidPublicKey());
}

function loadDemoPushSubscriptions(): Record<string, string> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(DEMO_PUSH_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function saveDemoPushSubscriptions(map: Record<string, string>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(DEMO_PUSH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(DEMO_PUSH_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Stockage local indisponible (navigation privée stricte)
  }
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  const sw = navigator.serviceWorker;
  if (typeof sw.getRegistration === 'function') {
    const existing = await sw.getRegistration();
    if (!existing) {
      return null;
    }
    return existing.active ? existing : sw.ready;
  }

  return sw.ready;
}

export async function getPushStatus(userId: string): Promise<WebPushStatus> {
  const supported = isWebPushSupported();
  const configured = isWebPushConfigured();
  const permission: NotificationPermission | 'unsupported' = supported
    ? Notification.permission
    : 'unsupported';

  if (!isSupabaseConfigured || !supabase) {
    const demoSubs = loadDemoPushSubscriptions();
    return {
      supported,
      configured,
      permission,
      subscribed: Boolean(userId && demoSubs[userId]),
    };
  }

  if (!supported) {
    return {
      supported: false,
      configured,
      permission: 'unsupported',
      subscribed: false,
    };
  }

  try {
    const registration = await getServiceWorkerRegistration();
    const subscription = registration?.pushManager
      ? await registration.pushManager.getSubscription()
      : null;

    return {
      supported: true,
      configured,
      permission,
      subscribed: Boolean(subscription) && permission === 'granted',
    };
  } catch {
    return {
      supported: true,
      configured,
      permission,
      subscribed: false,
    };
  }
}

export async function subscribeToWebPush(userId: string): Promise<WebPushStatus> {
  if (!userId.trim()) {
    throw new Error('Profil utilisateur requis pour activer les notifications push.');
  }

  if (!isSupabaseConfigured || !supabase) {
    const demoSubs = loadDemoPushSubscriptions();
    demoSubs[userId] = new Date().toISOString();
    saveDemoPushSubscriptions(demoSubs);
    return getPushStatus(userId);
  }

  if (!isWebPushSupported()) {
    throw new Error('Les notifications push ne sont pas supportées par ce navigateur.');
  }

  const vapidPublicKey = getVapidPublicKey();
  if (!vapidPublicKey) {
    throw new Error(
      'Clé publique VAPID manquante. Configure VITE_VAPID_PUBLIC_KEY pour activer le push.',
    );
  }

  const permission =
    Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();

  if (permission === 'denied') {
    throw new Error(
      'Permission de notifications bloquée. Autorise-les dans les réglages de ton navigateur.',
    );
  }

  if (permission !== 'granted') {
    throw new Error('Autorisation de notifications non accordée.');
  }

  const registration = await getServiceWorkerRegistration();
  if (!registration || !registration.pushManager) {
    throw new Error('Le Service Worker n’est pas encore prêt. Recharge la page puis réessaie.');
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const json = subscription.toJSON();
  const endpoint = json.endpoint ?? subscription.endpoint;
  const p256dh = json.keys?.p256dh ?? '';
  const auth = json.keys?.auth ?? '';

  if (!endpoint || !p256dh || !auth) {
    throw new Error('Abonnement push incomplet retourné par le navigateur.');
  }

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint,
      p256dh,
      auth,
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' },
  );

  if (error) {
    throw new Error(`Impossible d’enregistrer l’abonnement push : ${error.message}`);
  }

  return {
    supported: true,
    configured: true,
    permission: 'granted',
    subscribed: true,
  };
}

export async function unsubscribeFromWebPush(userId: string): Promise<WebPushStatus> {
  if (!isSupabaseConfigured || !supabase) {
    const demoSubs = loadDemoPushSubscriptions();
    if (userId && demoSubs[userId]) {
      delete demoSubs[userId];
      saveDemoPushSubscriptions(demoSubs);
    }
    return getPushStatus(userId);
  }

  if (isWebPushSupported()) {
    const registration = await getServiceWorkerRegistration();
    const subscription = registration?.pushManager
      ? await registration.pushManager.getSubscription()
      : null;

    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();

      const { error } = await supabase
        .from('push_subscriptions')
        .delete()
        .eq('user_id', userId)
        .eq('endpoint', endpoint);

      if (error) {
        throw new Error(`Impossible de supprimer l’abonnement push : ${error.message}`);
      }
    }
  }

  return getPushStatus(userId);
}

export async function sendTestPushNotification(): Promise<TestPushResult> {
  const title = 'RushDéfis — Test de notification';
  const options: NotificationOptions = {
    body: 'Les notifications push arrière-plan sont prêtes pour ton prochain défi !',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: 'rush-defis-push-test',
    data: { url: '/profile?tab=settings' },
  };

  if (typeof window !== 'undefined' && 'Notification' in window) {
    let permission: NotificationPermission = Notification.permission;
    if (permission === 'default') {
      try {
        permission = await Notification.requestPermission();
      } catch {
        // Ignorer si refusé ou bloqué hors geste utilisateur
      }
    }

    if (permission === 'granted') {
      try {
        const registration = await getServiceWorkerRegistration();
        if (registration && typeof registration.showNotification === 'function') {
          await registration.showNotification(title, options);
          return 'shown';
        }
      } catch {
        // Fallback sur Notification standard
      }

      try {
        new Notification(title, options);
        return 'shown';
      } catch {
        // Fallback simulation locale
      }
    }
  }

  return 'simulated';
}
