import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureException, parseSentryDsn, trackEvent } from './telemetry';

describe('parseSentryDsn', () => {
  it('parse un DSN Sentry HTTPS standard', () => {
    const parsed = parseSentryDsn('https://abc123def456@o987654.ingest.sentry.io/4501234567');
    expect(parsed).toEqual({
      protocol: 'https:',
      publicKey: 'abc123def456',
      host: 'o987654.ingest.sentry.io',
      pathPrefix: '',
      projectId: '4501234567',
      envelopeUrl: 'https://o987654.ingest.sentry.io/api/4501234567/envelope/',
    });
  });

  it('supporte un port personnalisé, une clé secrète legacy et un préfixe de chemin', () => {
    const parsed = parseSentryDsn(
      '  https://pubKey:legacySecret@sentry.example.com:8443/monitoring/v1/42  ',
    );
    expect(parsed).toEqual({
      protocol: 'https:',
      publicKey: 'pubKey',
      host: 'sentry.example.com:8443',
      pathPrefix: '/monitoring/v1',
      projectId: '42',
      envelopeUrl: 'https://sentry.example.com:8443/monitoring/v1/api/42/envelope/',
    });
  });

  it('accepte un DSN HTTP pour les instances auto-hébergées', () => {
    const parsed = parseSentryDsn('http://localkey@localhost:9000/1');
    expect(parsed).toEqual({
      protocol: 'http:',
      publicKey: 'localkey',
      host: 'localhost:9000',
      pathPrefix: '',
      projectId: '1',
      envelopeUrl: 'http://localhost:9000/api/1/envelope/',
    });
  });

  it('retourne null pour une chaîne vide, null ou undefined', () => {
    expect(parseSentryDsn('')).toBeNull();
    expect(parseSentryDsn('   ')).toBeNull();
    expect(parseSentryDsn(null)).toBeNull();
    expect(parseSentryDsn(undefined)).toBeNull();
  });

  it('retourne null pour des DSN invalides', () => {
    expect(parseSentryDsn('not-a-valid-url')).toBeNull();
    expect(parseSentryDsn('https://o123.ingest.sentry.io/456')).toBeNull(); // sans clé publique
    expect(parseSentryDsn('ftp://key@sentry.example.com/123')).toBeNull(); // mauvais protocole
    expect(parseSentryDsn('https://key@sentry.example.com/')).toBeNull(); // sans projectId
    expect(parseSentryDsn('https://key@sentry.example.com/not-numeric')).toBeNull(); // projectId non numérique
  });
});

describe('captureException', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('ne lève jamais d’erreur sans DSN configuré (types variés et objets circulaires)', () => {
    vi.stubEnv('VITE_SENTRY_DSN', '');
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const circular: Record<string, unknown> = { label: 'loop' };
    circular.self = circular;

    expect(() => captureException(new Error('Crash test'))).not.toThrow();
    expect(() => captureException('Erreur chaîne simple')).not.toThrow();
    expect(() => captureException(null)).not.toThrow();
    expect(() => captureException(undefined)).not.toThrow();
    expect(() => captureException(Symbol('sym'))).not.toThrow();
    expect(() => captureException(circular, { circular })).not.toThrow();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(consoleSpy).toHaveBeenCalled();
  });

  it('envoie une enveloppe Sentry via fetch keepalive quand VITE_SENTRY_DSN est valide', () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://pub999@o111.ingest.sentry.io/222');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    expect(() =>
      captureException(new TypeError('Impossible de lire la propriété'), {
        source: 'ErrorBoundary',
        attempt: 1,
      }),
    ).not.toThrow();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://o111.ingest.sentry.io/api/222/envelope/?sentry_key=pub999&sentry_version=7');
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);

    const lines = String(init.body).split('\n');
    expect(lines).toHaveLength(3);

    const header = JSON.parse(lines[0]) as { event_id: string; dsn: string };
    const itemHeader = JSON.parse(lines[1]) as { type: string };
    const payload = JSON.parse(lines[2]) as {
      level: string;
      exception: { values: { type: string; value: string }[] };
      extra: { source: string; attempt: number };
    };

    expect(header.event_id).toHaveLength(32);
    expect(header.dsn).toBe('https://pub999@o111.ingest.sentry.io/222');
    expect(itemHeader.type).toBe('event');
    expect(payload.level).toBe('error');
    expect(payload.exception.values[0]).toEqual({
      type: 'TypeError',
      value: 'Impossible de lire la propriété',
    });
    expect(payload.extra.source).toBe('ErrorBoundary');
    expect(payload.extra.attempt).toBe(1);
  });

  it('ne lève jamais d’erreur même si fetch échoue de façon synchrone ou asynchrone', () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://pub999@o111.ingest.sentry.io/222');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network down')),
    );
    expect(() => captureException(new Error('Async fail'))).not.toThrow();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => {
        throw new Error('Sync fetch crash');
      }),
    );
    expect(() => captureException(new Error('Sync fail'))).not.toThrow();
  });
});

describe('trackEvent', () => {
  it('est un hook non bloquant qui ne lève jamais d’erreur', () => {
    expect(() => trackEvent('session_started', { mode: 'coop', durationHours: 10 })).not.toThrow();
    expect(() => trackEvent('')).not.toThrow();
  });
});
