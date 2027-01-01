export interface ParsedSentryDsn {
  protocol: 'http:' | 'https:';
  publicKey: string;
  host: string;
  pathPrefix: string;
  projectId: string;
  envelopeUrl: string;
}

/**
 * Parse et valide un DSN Sentry au format standard :
 * `https://<public_key>@<host>[:<port>][<path_prefix>]/<project_id>`
 */
export function parseSentryDsn(dsn: string | null | undefined): ParsedSentryDsn | null {
  if (typeof dsn !== 'string') return null;
  const trimmed = dsn.trim();
  if (!trimmed) return null;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return null;
  }

  const publicKey = parsedUrl.username.trim();
  if (!publicKey || !parsedUrl.host) {
    return null;
  }

  const segments = parsedUrl.pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    return null;
  }

  const projectId = segments[segments.length - 1];
  if (!/^\d+$/.test(projectId)) {
    return null;
  }

  const prefixSegments = segments.slice(0, -1);
  const pathPrefix = prefixSegments.length > 0 ? `/${prefixSegments.join('/')}` : '';
  const protocol = parsedUrl.protocol;
  const host = parsedUrl.host;
  const envelopeUrl = `${protocol}//${host}${pathPrefix}/api/${projectId}/envelope/`;

  return {
    protocol,
    publicKey,
    host,
    pathPrefix,
    projectId,
    envelopeUrl,
  };
}

function generateEventId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '');
    }
  } catch {
    // Fallback pseudo-aléatoire ci-dessous
  }

  let id = '';
  for (let i = 0; i < 32; i += 1) {
    id += Math.floor(Math.random() * 16).toString(16);
  }
  return id;
}

function normalizeError(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) {
    return {
      name: error.name || 'Error',
      message: error.message || 'Erreur inconnue',
      stack: error.stack,
    };
  }

  if (typeof error === 'string') {
    return {
      name: 'Error',
      message: error || 'Erreur inconnue',
    };
  }

  try {
    const serialized = JSON.stringify(error);
    if (serialized !== undefined) {
      return {
        name: 'Error',
        message: serialized,
      };
    }
  } catch {
    // Fallback sur String(error)
  }

  try {
    return {
      name: 'Error',
      message: String(error),
    };
  } catch {
    return {
      name: 'Error',
      message: 'Erreur non sérialisable',
    };
  }
}

function safeJsonStringify(value: unknown): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(value, (_key, currentValue: unknown) => {
    if (typeof currentValue === 'bigint') {
      return currentValue.toString();
    }
    if (typeof currentValue === 'symbol') {
      return currentValue.toString();
    }
    if (typeof currentValue === 'object' && currentValue !== null) {
      if (seen.has(currentValue)) {
        return '[Circular]';
      }
      seen.add(currentValue);
    }
    return currentValue;
  });
}

function getConfiguredDsn(): string {
  try {
    const raw = import.meta.env.VITE_SENTRY_DSN as string | undefined;
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

/**
 * Envoie une exception vers Sentry (protocole Envelope léger via fetch keepalive)
 * si `VITE_SENTRY_DSN` est configuré, sinon journalise proprement en développement.
 * Ne lève jamais d'erreur.
 */
export function captureException(error: unknown, context?: Record<string, unknown>): void {
  try {
    const normalized = normalizeError(error);
    const rawDsn = getConfiguredDsn();
    const parsedDsn = parseSentryDsn(rawDsn);

    if (!parsedDsn) {
      if (import.meta.env.DEV) {
        console.error('[RushDéfis Telemetry]', normalized.name, normalized.message, context ?? {});
      }
      return;
    }

    if (typeof fetch !== 'function') {
      return;
    }

    const eventId = generateEventId();
    const nowIso = new Date().toISOString();
    const timestamp = Date.now() / 1000;
    const currentUrl =
      typeof window !== 'undefined' && window.location ? window.location.href : undefined;

    const envelopeHeader = safeJsonStringify({
      event_id: eventId,
      sent_at: nowIso,
      dsn: rawDsn,
    });

    const itemHeader = safeJsonStringify({
      type: 'event',
      content_type: 'application/json',
    });

    const extra: Record<string, unknown> = {
      ...(context ?? {}),
    };
    if (normalized.stack) {
      extra.stack = normalized.stack;
    }

    const eventPayload = safeJsonStringify({
      event_id: eventId,
      timestamp,
      platform: 'javascript',
      level: 'error',
      environment: import.meta.env.MODE || 'production',
      exception: {
        values: [
          {
            type: normalized.name,
            value: normalized.message,
          },
        ],
      },
      extra,
      ...(currentUrl ? { request: { url: currentUrl } } : {}),
    });

    const body = `${envelopeHeader}\n${itemHeader}\n${eventPayload}`;
    const endpoint = `${parsedDsn.envelopeUrl}?sentry_key=${encodeURIComponent(
      parsedDsn.publicKey,
    )}&sentry_version=7`;

    void Promise.resolve(
      fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=UTF-8',
        },
        body,
        keepalive: true,
      }),
    ).catch(() => {
      // Échec réseau silencieux : la télémétrie ne doit jamais perturber l'utilisateur
    });
  } catch {
    // Garantie stricte : captureException ne jette jamais d'erreur
  }
}

/**
 * Hook léger d'analytics produit (no-op extensible, non bloquant).
 */
export function trackEvent(
  name: string,
  props?: Record<string, string | number | boolean>,
): void {
  try {
    if (!name.trim()) return;
    void props;
  } catch {
    // No-op sécurisé
  }
}
