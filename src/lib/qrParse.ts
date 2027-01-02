import { parseInviteCode } from './inviteCode';

const SESSION_CODE_RE = /^[A-Z0-9]{4,8}$/;
const FRIEND_CODE_RE = /^[A-Z0-9]{2,16}#[0-9]{4}$/;
const FRIEND_CODE_INLINE_RE = /\b([A-Za-z0-9]{2,16}#[0-9]{4})\b/;

function safeDecodeURIComponent(value: string): string {
  let current = value;
  for (let i = 0; i < 2; i += 1) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      current = decoded;
    } catch {
      break;
    }
  }
  return current;
}

function normalizeFriendCode(candidate: string): string | null {
  const decoded = safeDecodeURIComponent(candidate.trim()).trim().toUpperCase();
  return FRIEND_CODE_RE.test(decoded) ? decoded : null;
}

function extractFriendCodeFromUrlString(rawUrl: string): string | null {
  try {
    const normalizedInput = /^friends\?/i.test(rawUrl) ? `/${rawUrl}` : rawUrl;
    const parsed = new URL(normalizedInput, 'https://rushdefis.local');
    const addParam = parsed.searchParams.get('add');
    if (!addParam) return null;

    const fromParam = normalizeFriendCode(addParam);
    if (fromParam) return fromParam;

    // Gère un lien partagé avec '#' non encodé (ex: /friends?add=CHLOE#5590)
    if (!addParam.includes('#') && /^#[0-9]{4}$/.test(parsed.hash)) {
      return normalizeFriendCode(`${addParam}${parsed.hash}`);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extrait un code de session RushDéfis (4 à 8 caractères alphanumériques) depuis
 * un contenu QR brut : code direct (`10H0`, `RUSH-10H0`), lien `/join/10H0` ou message d'invitation.
 * Retourne `null` si le contenu ne correspond pas à un code de session valide.
 */
export function extractSessionCodeFromQr(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Une URL qui ne cible pas /join/ ne doit pas être interprétée comme un code de session
  const looksLikeUrl = /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/');
  if (looksLikeUrl && !/\/join\/[A-Za-z0-9_-]+/i.test(trimmed)) {
    return null;
  }

  try {
    const parsed = parseInviteCode(trimmed).toUpperCase();
    return SESSION_CODE_RE.test(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Extrait un Code Ami RushDéfis au format `NAME#XXXX` depuis un texte brut,
 * un lien `/friends?add=CHLOE%235590` (complet ou relatif) ou un message de partage.
 * Retourne `null` si aucun Code Ami valide n'est détecté.
 */
export function extractFriendCodeFromQr(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Code direct (brut ou encodé URL)
  const direct = normalizeFriendCode(trimmed);
  if (direct) return direct;

  // 2. URL complète ou relative
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/') || /^friends\?/i.test(trimmed)) {
    return extractFriendCodeFromUrlString(trimmed);
  }

  // 3. Message contenant un lien intégré
  const embeddedUrls = trimmed.match(/(?:https?:\/\/[^\s]+|\/friends\?[^\s]+)/gi);
  if (embeddedUrls) {
    for (const candidateUrl of embeddedUrls) {
      const fromUrl = extractFriendCodeFromUrlString(candidateUrl);
      if (fromUrl) return fromUrl;
    }
  }

  // 4. Message texte contenant un Code Ami (après retrait des URL pour éviter les faux positifs sur #ancre)
  const textWithoutUrls = trimmed.replace(/https?:\/\/[^\s]+/gi, ' ');
  const inlineMatch = textWithoutUrls.match(FRIEND_CODE_INLINE_RE);
  if (inlineMatch?.[1]) {
    return normalizeFriendCode(inlineMatch[1]);
  }

  return null;
}
