/**
 * Extrait et normalise un code d'invitation court RushDéfis (sans préfixe "RUSH-") depuis :
 * - un code direct ("10H0", "10h0", "clsh")
 * - un ancien code préfixé ("RUSH-10H0", "rush 9x4b", "rushaut1")
 * - un lien complet ("https://rushdefis.app/join/10H0?ref=wa" ou "/join/RUSH-10H0")
 * - un message collé ("Rejoins-moi avec le code 9X4B !")
 */
export function parseInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // 1. Lien contenant /join/<CODE>
  const urlMatch = trimmed.match(/\/join\/([A-Za-z0-9_-]+)/i);
  if (urlMatch?.[1]) {
    return parseInviteCode(decodeURIComponent(urlMatch[1]));
  }

  // 2. Ancien format explicite RUSH-XXXX ou RUSH XXXX (y compris dans une phrase)
  const legacySeparatedMatch = trimmed.match(/\bRUSH[\s_-]+([A-Za-z0-9]{4,8})\b/i);
  if (legacySeparatedMatch?.[1]) {
    return legacySeparatedMatch[1].toUpperCase();
  }

  // 3. Ancien format collé sans séparateur en entrée directe (ex: "rushaut1")
  const legacyCompactMatch = trimmed.match(/^RUSH([A-Za-z0-9]{4,8})$/i);
  if (legacyCompactMatch?.[1]) {
    return legacyCompactMatch[1].toUpperCase();
  }

  // 4. Phrase collée contenant "code XXXX" (ex: "Rejoins avec le code 9X4B !")
  const sentenceMatch = trimmed.match(/\bcode\s*[:#-]?\s*([A-Za-z0-9]{4,8})\b/i);
  if (sentenceMatch?.[1]) {
    return sentenceMatch[1].toUpperCase();
  }

  // 5. Code direct normalisé en majuscules sans espaces
  return trimmed
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/^RUSH[-_]?/, '');
}
