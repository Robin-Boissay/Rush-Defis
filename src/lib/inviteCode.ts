/**
 * Extrait et normalise un code d'invitation RushDéfis depuis :
 * - un code direct ("RUSH-10H0", "rush 10h0", "rush10h0")
 * - un suffixe seul ("10H0" -> "RUSH-10H0")
 * - un lien complet ("https://rushdefis.app/join/RUSH-10H0?ref=wa")
 * - un message collé ("Rejoins-moi avec RUSH-9X4B !")
 */
export function parseInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // 1. Lien contenant /join/<CODE>
  const urlMatch = trimmed.match(/\/join\/([A-Za-z0-9_-]+)/i);
  if (urlMatch?.[1]) {
    return parseInviteCode(decodeURIComponent(urlMatch[1]));
  }

  // 2. Motif explicite RUSH-XXXX ou RUSH XXXX dans une phrase
  const explicitMatch = trimmed.match(/RUSH[\s_-]*([A-Za-z0-9]{4,8})/i);
  if (explicitMatch?.[1]) {
    return `RUSH-${explicitMatch[1].toUpperCase()}`;
  }

  // 3. Suffixe court de 4 caractères alphanumériques (ex: "10H0")
  const compact = trimmed.toUpperCase().replace(/\s+/g, '');
  if (/^[A-Z0-9]{4}$/.test(compact)) {
    return `RUSH-${compact}`;
  }

  return compact;
}
