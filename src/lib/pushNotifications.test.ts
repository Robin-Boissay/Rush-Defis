import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEMO_PUSH_STORAGE_KEY,
  getPushStatus,
  getVapidPublicKey,
  isWebPushConfigured,
  isWebPushSupported,
  sendTestPushNotification,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  urlBase64ToUint8Array,
} from './pushNotifications';

interface BrowserPushMockOptions {
  hasServiceWorker?: boolean;
  hasPushManager?: boolean;
  hasNotification?: boolean;
  permission?: NotificationPermission;
  requestPermissionResult?: NotificationPermission;
  registration?: Partial<ServiceWorkerRegistration> | null;
}

function createStorageMock() {
  const store = new Map<string, string>();
  const storage: Storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  };
  return { store, storage };
}

function installPushBrowserMocks(opts: BrowserPushMockOptions = {}) {
  const {
    hasServiceWorker = true,
    hasPushManager = true,
    hasNotification = true,
    permission = 'default',
    requestPermissionResult = 'granted',
    registration = null,
  } = opts;

  const { store, storage } = createStorageMock();
  let currentPermission: NotificationPermission = permission;

  const NotificationMock = Object.assign(
    vi.fn(function MockNotification() {
      // Constructeur Notification factice
    }),
    {
      get permission(): NotificationPermission {
        return currentPermission;
      },
      requestPermission: vi.fn(async (): Promise<NotificationPermission> => {
        currentPermission = requestPermissionResult;
        return currentPermission;
      }),
    },
  );

  const windowObj: Record<string, unknown> = {
    localStorage: storage,
  };
  if (hasPushManager) {
    windowObj.PushManager = function MockPushManager() {};
  }
  if (hasNotification) {
    windowObj.Notification = NotificationMock;
  }

  const navigatorObj: Record<string, unknown> = {
    userAgent: 'RushDefisTestAgent/1.0',
  };
  if (hasServiceWorker) {
    navigatorObj.serviceWorker = {
      getRegistration: vi.fn(async () => registration ?? undefined),
      ready: Promise.resolve(registration as ServiceWorkerRegistration),
    };
  }

  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'window', {
    value: windowObj,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: navigatorObj,
    configurable: true,
    writable: true,
  });

  if (hasNotification) {
    Object.defineProperty(globalThis, 'Notification', {
      value: NotificationMock,
      configurable: true,
      writable: true,
    });
  } else {
    Reflect.deleteProperty(globalThis, 'Notification');
  }

  return {
    store,
    NotificationMock,
    setPermission: (next: NotificationPermission) => {
      currentPermission = next;
    },
  };
}

describe('pushNotifications', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    installPushBrowserMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  describe('urlBase64ToUint8Array', () => {
    it('décode correctement une chaîne Base64URL avec caractères - et _ sans padding', () => {
      // Octets [0xfb, 0xff, 0xbf] -> base64 "+/+/" -> base64url "-_-_"
      const decoded = urlBase64ToUint8Array('-_-_');
      expect(Array.from(decoded)).toEqual([0xfb, 0xff, 0xbf]);
    });

    it('décode une chaîne sans padding nécessitant 1 ou 2 signes =', () => {
      // "Rush" -> "UnVzaA" (manque "==")
      const decoded = urlBase64ToUint8Array('UnVzaA');
      expect(Array.from(decoded)).toEqual([82, 117, 115, 104]);
    });

    it('décode une clé publique VAPID P-256 non compressée de 65 octets', () => {
      const bytes = new Uint8Array(65);
      bytes[0] = 0x04;
      for (let i = 1; i < 65; i += 1) {
        bytes[i] = (i * 13) % 256;
      }
      const base64 = btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      const decoded = urlBase64ToUint8Array(`  ${base64}  `);
      expect(decoded).toBeInstanceOf(Uint8Array);
      expect(decoded.length).toBe(65);
      expect(decoded[0]).toBe(0x04);
      expect(Array.from(decoded)).toEqual(Array.from(bytes));
    });

    it('retourne un Uint8Array vide pour une chaîne vide ou composée d’espaces', () => {
      expect(urlBase64ToUint8Array('').length).toBe(0);
      expect(urlBase64ToUint8Array('   ').length).toBe(0);
    });
  });

  describe('détection de support et configuration VAPID', () => {
    it('détecte le support Web Push lorsque serviceWorker, PushManager et Notification sont présents', () => {
      installPushBrowserMocks({
        hasServiceWorker: true,
        hasPushManager: true,
        hasNotification: true,
      });
      expect(isWebPushSupported()).toBe(true);
    });

    it('retourne false si PushManager ou serviceWorker est absent', () => {
      installPushBrowserMocks({ hasPushManager: false });
      expect(isWebPushSupported()).toBe(false);

      installPushBrowserMocks({ hasServiceWorker: false });
      expect(isWebPushSupported()).toBe(false);

      installPushBrowserMocks({ hasNotification: false });
      expect(isWebPushSupported()).toBe(false);
    });

    it('lit et nettoie VITE_VAPID_PUBLIC_KEY via getVapidPublicKey et isWebPushConfigured', () => {
      vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '');
      expect(getVapidPublicKey()).toBeNull();
      expect(isWebPushConfigured()).toBe(false);

      vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '   ');
      expect(getVapidPublicKey()).toBeNull();
      expect(isWebPushConfigured()).toBe(false);

      vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '  BEl62iUYgUivxIkv69yViEuiBIa-Ib9  ');
      expect(getVapidPublicKey()).toBe('BEl62iUYgUivxIkv69yViEuiBIa-Ib9');
      expect(isWebPushConfigured()).toBe(true);
    });
  });

  describe('Mode Démo local', () => {
    it('simule l’activation et la désactivation via localStorage (rush_defis_demo_push_sub_v1)', async () => {
      const initial = await getPushStatus('demo-alex');
      expect(initial.subscribed).toBe(false);
      expect(initial.supported).toBe(true);

      const subscribed = await subscribeToWebPush('demo-alex');
      expect(subscribed.subscribed).toBe(true);
      expect(localStorage.getItem(DEMO_PUSH_STORAGE_KEY)).toContain('demo-alex');

      // Un autre utilisateur démo reste indépendant
      const otherUser = await getPushStatus('demo-sam');
      expect(otherUser.subscribed).toBe(false);

      const afterUnsub = await unsubscribeFromWebPush('demo-alex');
      expect(afterUnsub.subscribed).toBe(false);
      expect(localStorage.getItem(DEMO_PUSH_STORAGE_KEY)).toBeNull();
    });

    it('rejette un userId vide lors de l’activation', async () => {
      await expect(subscribeToWebPush('   ')).rejects.toThrow(/Profil utilisateur requis/);
    });
  });

  describe('Mode Production (Supabase + PushManager)', () => {
    it('abonne via PushManager, persiste dans push_subscriptions et désabonne proprement', async () => {
      vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'UnVzaA');

      const mockUnsubscribe = vi.fn(async () => true);
      let activeSubscription: PushSubscription | null = null;

      const fakeSubscription = {
        endpoint: 'https://push.example.com/sub/abc123',
        toJSON: () => ({
          endpoint: 'https://push.example.com/sub/abc123',
          keys: {
            p256dh: 'p256dh-test-key',
            auth: 'auth-test-key',
          },
        }),
        unsubscribe: vi.fn(async () => {
          activeSubscription = null;
          return mockUnsubscribe();
        }),
      } as unknown as PushSubscription;

      const subscribeSpy = vi.fn(async () => {
        activeSubscription = fakeSubscription;
        return fakeSubscription;
      });
      const getSubscriptionSpy = vi.fn(async () => activeSubscription);

      installPushBrowserMocks({
        permission: 'default',
        requestPermissionResult: 'granted',
        registration: {
          active: {} as ServiceWorker,
          pushManager: {
            getSubscription: getSubscriptionSpy,
            subscribe: subscribeSpy,
          } as unknown as PushManager,
        },
      });

      const upsertSpy = vi.fn(async () => ({ error: null }));
      const deleteEqEndpointSpy = vi.fn(async () => ({ error: null }));
      const deleteEqUserSpy = vi.fn(() => ({ eq: deleteEqEndpointSpy }));
      const deleteSpy = vi.fn(() => ({ eq: deleteEqUserSpy }));
      const fromSpy = vi.fn(() => ({
        upsert: upsertSpy,
        delete: deleteSpy,
      }));

      vi.resetModules();
      vi.doMock('./supabase', () => ({
        isSupabaseConfigured: true,
        supabase: { from: fromSpy },
      }));

      const prodMod = await import('./pushNotifications');

      const statusBefore = await prodMod.getPushStatus('user-42');
      expect(statusBefore.subscribed).toBe(false);
      expect(statusBefore.configured).toBe(true);

      const statusAfterSub = await prodMod.subscribeToWebPush('user-42');
      expect(statusAfterSub).toEqual({
        supported: true,
        configured: true,
        permission: 'granted',
        subscribed: true,
      });

      expect(subscribeSpy).toHaveBeenCalledTimes(1);
      const subscribeArg = (
        subscribeSpy.mock.calls[0] as unknown as [PushSubscriptionOptionsInit]
      )[0];
      expect(subscribeArg.userVisibleOnly).toBe(true);
      expect(subscribeArg.applicationServerKey).toBeInstanceOf(Uint8Array);
      expect(Array.from(subscribeArg.applicationServerKey as Uint8Array)).toEqual([
        82, 117, 115, 104,
      ]);

      expect(fromSpy).toHaveBeenCalledWith('push_subscriptions');
      expect(upsertSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: 'user-42',
          endpoint: 'https://push.example.com/sub/abc123',
          p256dh: 'p256dh-test-key',
          auth: 'auth-test-key',
        }),
        { onConflict: 'endpoint' },
      );

      const statusAfterUnsub = await prodMod.unsubscribeFromWebPush('user-42');
      expect(statusAfterUnsub.subscribed).toBe(false);
      expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
      expect(deleteEqUserSpy).toHaveBeenCalledWith('user_id', 'user-42');
      expect(deleteEqEndpointSpy).toHaveBeenCalledWith(
        'endpoint',
        'https://push.example.com/sub/abc123',
      );
    });

    it('échoue clairement si la permission est refusée en production', async () => {
      vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'UnVzaA');
      installPushBrowserMocks({
        permission: 'default',
        requestPermissionResult: 'denied',
      });

      vi.resetModules();
      vi.doMock('./supabase', () => ({
        isSupabaseConfigured: true,
        supabase: { from: vi.fn() },
      }));

      const prodMod = await import('./pushNotifications');
      await expect(prodMod.subscribeToWebPush('user-42')).rejects.toThrow(/Permission.*bloquée/i);
    });
  });

  describe('sendTestPushNotification', () => {
    it('affiche la notification via ServiceWorkerRegistration.showNotification si autorisé', async () => {
      const showNotification = vi.fn(async () => {});
      installPushBrowserMocks({
        permission: 'granted',
        registration: {
          active: {} as ServiceWorker,
          showNotification,
        },
      });

      const outcome = await sendTestPushNotification();
      expect(outcome).toBe('shown');
      expect(showNotification).toHaveBeenCalledWith(
        expect.stringContaining('RushDéfis'),
        expect.objectContaining({
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
        }),
      );
    });

    it('retourne "simulated" lorsque les notifications ne sont pas autorisées', async () => {
      installPushBrowserMocks({ permission: 'denied' });
      const outcome = await sendTestPushNotification();
      expect(outcome).toBe('simulated');
    });
  });
});
