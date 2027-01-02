/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
  type PrecacheEntry,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

interface PushNotificationPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

const DEFAULT_NOTIFICATION_ICON = '/pwa-192x192.png';
const DEFAULT_NOTIFICATION_TITLE = 'RushDéfis';
const DEFAULT_NOTIFICATION_BODY = 'Du nouveau dans ton défi en cours !';

clientsClaim();
void self.skipWaiting();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// Fallback SPA vers /index.html en excluant /api/ et les fichiers statiques avec extension
const navigationHandler = createHandlerBoundToURL('/index.html');
const navigationRoute = new NavigationRoute(navigationHandler, {
  denylist: [/^\/api\//, /\/[^/]+\.[^/]+$/],
});
registerRoute(navigationRoute);

// Polices Google Fonts (CacheFirst, 1 an)
registerRoute(
  /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
    ],
  }),
);

// Photos signées Supabase Storage (StaleWhileRevalidate, 7 jours, 120 entrées)
registerRoute(
  /^https?:\/\/[^/]+\/storage\/v1\/object\/sign\/challenge-photos\/.*/i,
  new StaleWhileRevalidate({
    cacheName: 'challenge-photos-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 120,
        maxAgeSeconds: 60 * 60 * 24 * 7,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  }),
);

function parsePushPayload(data: PushMessageData | null): PushNotificationPayload {
  if (!data) return {};
  try {
    const parsed: unknown = data.json();
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      return {
        title: typeof record.title === 'string' ? record.title : undefined,
        body: typeof record.body === 'string' ? record.body : undefined,
        url: typeof record.url === 'string' ? record.url : undefined,
        tag: typeof record.tag === 'string' ? record.tag : undefined,
        icon: typeof record.icon === 'string' ? record.icon : undefined,
        badge: typeof record.badge === 'string' ? record.badge : undefined,
      };
    }
  } catch {
    // Fallback texte brut si le payload n'est pas du JSON valide
  }

  try {
    const text = data.text().trim();
    if (text) {
      return { body: text };
    }
  } catch {
    // Ignorer si illisible
  }

  return {};
}

function resolveSameOriginUrl(rawUrl: unknown): string {
  const fallback = new URL('/', self.location.origin).href;
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return fallback;
  }
  try {
    const resolved = new URL(rawUrl.trim(), self.location.origin);
    return resolved.origin === self.location.origin ? resolved.href : fallback;
  } catch {
    return fallback;
  }
}

self.addEventListener('push', (event: PushEvent) => {
  const payload = parsePushPayload(event.data);
  const title = payload.title?.trim() || DEFAULT_NOTIFICATION_TITLE;
  const body = payload.body?.trim() || DEFAULT_NOTIFICATION_BODY;
  const icon = payload.icon?.trim() || DEFAULT_NOTIFICATION_ICON;
  const badge = payload.badge?.trim() || DEFAULT_NOTIFICATION_ICON;
  const targetUrl = resolveSameOriginUrl(payload.url);

  const options: NotificationOptions = {
    body,
    icon,
    badge,
    tag: payload.tag?.trim() || undefined,
    data: { url: targetUrl },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();

  const notifData = event.notification.data as { url?: unknown } | null | undefined;
  const targetUrl = resolveSameOriginUrl(notifData?.url);

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const exactClient = windowClients.find((client) => client.url === targetUrl);
      const sameOriginClient =
        exactClient ??
        windowClients.find((client) => {
          try {
            return new URL(client.url).origin === self.location.origin;
          } catch {
            return false;
          }
        });

      if (sameOriginClient) {
        await sameOriginClient.focus();
        if (sameOriginClient.url !== targetUrl && 'navigate' in sameOriginClient) {
          try {
            await sameOriginClient.navigate(targetUrl);
          } catch {
            // Certains navigateurs refusent navigate() sur un onglet particulier
          }
        }
        return;
      }

      await self.clients.openWindow(targetUrl);
    })(),
  );
});
