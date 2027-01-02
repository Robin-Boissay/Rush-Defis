// Edge Function Deno Supabase : envoi de notifications Web Push (VAPID)
// Déploiement :
//   supabase secrets set VAPID_PUBLIC_KEY="..." VAPID_PRIVATE_KEY="..." VAPID_SUBJECT="mailto:..."
//   supabase functions deploy send-push

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

interface SendPushRequest {
  userIds?: string[];
  sessionId?: string;
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface WebPushErrorShape {
  statusCode?: number;
  message?: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function extractStatusCode(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const candidate = (err as WebPushErrorShape).statusCode;
  return typeof candidate === 'number' ? candidate : null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Méthode HTTP non autorisée.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim();
  const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY')?.trim();
  const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY')?.trim();
  const vapidSubject = Deno.env.get('VAPID_SUBJECT')?.trim() || 'mailto:noreply@rushdefis.app';

  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceRoleKey) {
    return jsonResponse({ error: 'Variables Supabase serveur manquantes.' }, 500);
  }

  if (!vapidPublicKey || !vapidPrivateKey) {
    return jsonResponse(
      { error: 'Clés VAPID non configurées (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).' },
      503,
    );
  }

  // 1. Vérification stricte du JWT de l'appelant
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Jeton d’authentification manquant.' }, 401);
  }

  const jwt = authHeader.slice('Bearer '.length).trim();
  if (!jwt) {
    return jsonResponse({ error: 'Jeton d’authentification invalide.' }, 401);
  }

  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });

  const {
    data: { user: caller },
    error: authError,
  } = await authClient.auth.getUser(jwt);

  if (authError || !caller) {
    return jsonResponse({ error: 'Session expirée ou non autorisée.' }, 401);
  }

  // 2. Lecture et validation du payload JSON
  let body: SendPushRequest;
  try {
    const raw: unknown = await req.json();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return jsonResponse({ error: 'Corps JSON invalide.' }, 400);
    }
    body = raw as SendPushRequest;
  } catch {
    return jsonResponse({ error: 'Corps JSON illisible.' }, 400);
  }

  const title = body.title?.trim() || 'RushDéfis';
  const message = body.body?.trim();
  if (!message) {
    return jsonResponse({ error: 'Le champ "body" est requis.' }, 400);
  }

  const serviceClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 3. Résolution sécurisée des destinataires autorisés
  const requestedUserIds = new Set<string>(
    Array.isArray(body.userIds)
      ? body.userIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [],
  );

  const authorizedUserIds = new Set<string>();

  if (body.sessionId && body.sessionId.trim()) {
    const sessionId = body.sessionId.trim();
    const { data: participants, error: participantsError } = await serviceClient
      .from('session_participants')
      .select('user_id')
      .eq('session_id', sessionId);

    if (participantsError) {
      return jsonResponse({ error: 'Impossible de vérifier les participants de la session.' }, 500);
    }

    const sessionUserIds = (participants ?? []).map((row: { user_id: string }) => row.user_id);
    if (!sessionUserIds.includes(caller.id)) {
      return jsonResponse({ error: 'Accès refusé à cette session.' }, 403);
    }

    for (const uid of sessionUserIds) {
      if (requestedUserIds.size > 0) {
        if (requestedUserIds.has(uid)) authorizedUserIds.add(uid);
      } else if (uid !== caller.id) {
        authorizedUserIds.add(uid);
      }
    }
  } else if (requestedUserIds.size > 0) {
    // Autorise l'envoi vers soi-même ou vers ses amis acceptés
    if (requestedUserIds.has(caller.id)) {
      authorizedUserIds.add(caller.id);
    }

    const otherTargets = Array.from(requestedUserIds).filter((id) => id !== caller.id);
    if (otherTargets.length > 0) {
      const { data: friendships } = await serviceClient
        .from('friendships')
        .select('requester_id, addressee_id')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${caller.id},addressee_id.eq.${caller.id}`);

      const friendIds = new Set<string>();
      for (const row of friendships ?? []) {
        const typedRow = row as { requester_id: string; addressee_id: string };
        friendIds.add(
          typedRow.requester_id === caller.id ? typedRow.addressee_id : typedRow.requester_id,
        );
      }

      for (const uid of otherTargets) {
        if (friendIds.has(uid)) {
          authorizedUserIds.add(uid);
        }
      }
    }
  } else {
    // Par défaut : notification de test envoyée à l'appelant lui-même
    authorizedUserIds.add(caller.id);
  }

  const targetIds = Array.from(authorizedUserIds);
  if (targetIds.length === 0) {
    return jsonResponse({ ok: true, sent: 0, failed: 0, removed: 0 });
  }

  // 4. Récupération des abonnements Web Push en base
  const { data: subscriptions, error: subError } = await serviceClient
    .from('push_subscriptions')
    .select('id, user_id, endpoint, p256dh, auth')
    .in('user_id', targetIds);

  if (subError) {
    return jsonResponse({ error: 'Impossible de charger les abonnements push.' }, 500);
  }

  const rows = (subscriptions ?? []) as PushSubscriptionRow[];
  if (rows.length === 0) {
    return jsonResponse({ ok: true, sent: 0, failed: 0, removed: 0 });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const notificationPayload = JSON.stringify({
    title,
    body: message,
    url: body.url?.trim() || '/',
    tag: body.tag?.trim() || undefined,
    icon: body.icon?.trim() || '/pwa-192x192.png',
    badge: body.badge?.trim() || '/pwa-192x192.png',
  });

  // 5. Envoi parallèle et nettoyage automatique des endpoints 404/410 expirés
  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    rows.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          notificationPayload,
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode = extractStatusCode(err);
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    }),
  );

  let removed = 0;
  if (expiredIds.length > 0) {
    const { error: deleteError } = await serviceClient
      .from('push_subscriptions')
      .delete()
      .in('id', expiredIds);
    if (!deleteError) {
      removed = expiredIds.length;
    }
  }

  return jsonResponse({ ok: true, sent, failed, removed });
});
