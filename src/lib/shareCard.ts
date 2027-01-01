import type { SessionBadge, SessionBundle, SessionMode, SessionStatus } from '../types';
import { formatChallengeValue, formatHumanDuration, formatShortDate, getInitials } from './format';
import {
  computeSessionBadges,
  computeStandings,
  getActiveLogs,
  getChallengePooledValue,
  getCompletionRatio,
  getEffectiveChallengeTarget,
  getParticipantName,
  getSessionElapsedSeconds,
} from './stats';

export const MAX_SHARE_CARD_PODIUM = 3;
export const MAX_SHARE_CARD_BADGES = 4;
export const MAX_SHARE_CARD_PHOTOS = 6;
export const MAX_SHARE_CARD_HIGHLIGHTS = 4;

export const SHARE_CARD_MOSAIC_TEMPLATES = [3, 4, 6, 9, 12] as const;
export type ShareCardMosaicTemplate = (typeof SHARE_CARD_MOSAIC_TEMPLATES)[number];

export interface ShareCardMosaicOptions {
  templateCount?: ShareCardMosaicTemplate;
  selectedPhotoIds?: string[];
}

export interface ShareCardPodiumEntry {
  rank: 1 | 2 | 3;
  userId: string;
  displayName: string;
  teamName: string | null;
  points: number;
  completionPct: number;
  initials: string;
}

export interface ShareCardPhotoItem {
  id: string;
  url: string;
  slotLabel: string;
  caption: string;
  authorName: string;
}

export interface ShareCardChallengeHighlight {
  id: string;
  title: string;
  progressLabel: string;
  completionPct: number;
  completed: boolean;
}

export interface ShareCardData {
  title: string;
  mode: SessionMode;
  modeLabel: string;
  statusLabel: string;
  dateLabel: string;
  durationLabel: string;
  elapsedDurationLabel: string;
  overallCompletionPct: number;
  completedChallengesCount: number;
  totalChallengeInstances: number;
  participantsCount: number;
  totalActionsCount: number;
  podium: ShareCardPodiumEntry[];
  badges: SessionBadge[];
  photos: ShareCardPhotoItem[];
  challengeHighlights: ShareCardChallengeHighlight[];
  fileName: string;
}

export function getAvailableMosaicTemplates(totalPhotosCount: number): ShareCardMosaicTemplate[] {
  const safeCount = Number.isFinite(totalPhotosCount)
    ? Math.max(0, Math.floor(totalPhotosCount))
    : 0;
  return SHARE_CARD_MOSAIC_TEMPLATES.filter((count) => count <= safeCount);
}

export function getDefaultMosaicTemplate(totalPhotosCount: number): ShareCardMosaicTemplate | null {
  const available = getAvailableMosaicTemplates(totalPhotosCount).filter(
    (count) => count <= MAX_SHARE_CARD_PHOTOS,
  );
  return available.length > 0 ? available[available.length - 1] : null;
}

export function getSessionModeLabel(mode: SessionMode): string {
  switch (mode) {
    case 'coop':
      return 'Coopératif';
    case 'competitive_solo':
      return 'Compétitif Solo';
    case 'competitive_teams':
      return 'Compétitif Équipes';
  }
}

export function getSessionStatusLabel(status: SessionStatus): string {
  switch (status) {
    case 'waiting':
      return 'En attente';
    case 'active':
      return 'En cours';
    case 'paused':
      return 'En pause';
    case 'completed':
      return 'Terminée';
  }
}

export function slugifySessionTitle(title: string): string {
  const normalized = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');

  return normalized || 'session';
}

export function buildShareCardFileName(title: string): string {
  return `rushdefis-bilan-${slugifySessionTitle(title)}.png`;
}

function resolvePhotoSlotLabel(
  slotIndex: number | null,
  createdAt: string,
  startedAt: string | null,
  durationSeconds: number,
): string {
  if (slotIndex !== null && Number.isFinite(slotIndex) && slotIndex > 0) {
    return `H${Math.round(slotIndex)}`;
  }

  if (startedAt) {
    const startMs = new Date(startedAt).getTime();
    const createdMs = new Date(createdAt).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(createdMs)) {
      const hoursCount = Math.max(1, Math.min(24, Math.ceil(durationSeconds / 3600)));
      const offsetSec = Math.max(0, (createdMs - startMs) / 1000);
      const computedSlot = Math.min(hoursCount, Math.floor(offsetSec / 3600) + 1);
      return `H${computedSlot}`;
    }
  }

  return 'Photo';
}

export function getSessionShareCardPhotos(bundle: SessionBundle): ShareCardPhotoItem[] {
  const { session, participants } = bundle;
  const activeLogs = getActiveLogs(bundle.logs);

  const photoLogs = activeLogs
    .filter((log) => {
      const candidate = (log.photo_url || log.photo_path || '').trim();
      return candidate.length > 0;
    })
    .sort((a, b) => {
      const aHasSlot = a.slot_index !== null && a.slot_index > 0;
      const bHasSlot = b.slot_index !== null && b.slot_index > 0;
      if (aHasSlot && bHasSlot && a.slot_index !== b.slot_index) {
        return (a.slot_index as number) - (b.slot_index as number);
      }
      if (aHasSlot !== bHasSlot) {
        return aHasSlot ? -1 : 1;
      }
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });

  return photoLogs.map((log) => {
    const url = (log.photo_url || log.photo_path || '').trim();
    const slotLabel = resolvePhotoSlotLabel(
      log.slot_index,
      log.created_at,
      session.started_at,
      session.duration_seconds,
    );
    const trimmedNote = log.note?.trim();
    const caption =
      trimmedNote && trimmedNote.length > 0
        ? trimmedNote
        : slotLabel !== 'Photo'
          ? `Souvenir ${slotLabel}`
          : 'Photo souvenir';

    return {
      id: log.id,
      url,
      slotLabel,
      caption,
      authorName: getParticipantName(participants, log.user_id),
    };
  });
}

function resolveMosaicPhotos(
  allPhotos: ShareCardPhotoItem[],
  options?: ShareCardMosaicOptions,
): ShareCardPhotoItem[] {
  if (allPhotos.length === 0) return [];

  const maxSupportedPhotos = SHARE_CARD_MOSAIC_TEMPLATES[SHARE_CARD_MOSAIC_TEMPLATES.length - 1];
  const hasTemplate = options?.templateCount !== undefined;
  const hasSelection = options?.selectedPhotoIds !== undefined;

  if (!hasTemplate && !hasSelection) {
    return allPhotos.slice(0, Math.min(allPhotos.length, MAX_SHARE_CARD_PHOTOS));
  }

  const photoById = new Map(allPhotos.map((photo) => [photo.id, photo]));
  const uniqueRequestedIds = hasSelection ? Array.from(new Set(options.selectedPhotoIds)) : [];
  const validSelected = uniqueRequestedIds
    .map((id) => photoById.get(id))
    .filter((photo): photo is ShareCardPhotoItem => photo !== undefined);

  let targetCount: number;
  if (hasTemplate && options.templateCount !== undefined) {
    if (allPhotos.length < 3) {
      targetCount = allPhotos.length;
    } else {
      const available = getAvailableMosaicTemplates(allPhotos.length);
      if (available.includes(options.templateCount)) {
        targetCount = options.templateCount;
      } else {
        const fitting = available.filter((count) => count <= options.templateCount!);
        targetCount =
          fitting.length > 0
            ? fitting[fitting.length - 1]
            : (available[available.length - 1] ?? allPhotos.length);
      }
    }
  } else {
    if (validSelected.length === 0) {
      return allPhotos.slice(0, Math.min(allPhotos.length, MAX_SHARE_CARD_PHOTOS));
    }
    targetCount = Math.min(uniqueRequestedIds.length, allPhotos.length, maxSupportedPhotos);
  }

  const chosen: ShareCardPhotoItem[] = [];
  const chosenIds = new Set<string>();

  for (const photo of validSelected) {
    if (chosen.length >= targetCount) break;
    chosen.push(photo);
    chosenIds.add(photo.id);
  }

  for (const photo of allPhotos) {
    if (chosen.length >= targetCount) break;
    if (!chosenIds.has(photo.id)) {
      chosen.push(photo);
      chosenIds.add(photo.id);
    }
  }

  return chosen;
}

export function buildShareCardData(
  bundle: SessionBundle,
  options?: ShareCardMosaicOptions,
): ShareCardData {
  const { session, participants, challenges } = bundle;
  const activeLogs = getActiveLogs(bundle.logs);
  const standings = computeStandings(bundle);
  const allBadges = computeSessionBadges(bundle);

  const podium: ShareCardPodiumEntry[] = standings.participants
    .slice(0, MAX_SHARE_CARD_PODIUM)
    .map((entry, idx) => ({
      rank: (idx + 1) as 1 | 2 | 3,
      userId: entry.userId,
      displayName: entry.profile.display_name,
      teamName: entry.teamName,
      points: entry.points,
      completionPct: entry.completionPct,
      initials: getInitials(entry.profile.display_name),
    }));

  const badges = allBadges.slice(0, MAX_SHARE_CARD_BADGES);

  const allPhotos = getSessionShareCardPhotos(bundle);
  const photos = resolveMosaicPhotos(allPhotos, options);

  const groupSize = Math.max(1, participants.length);
  const challengeHighlights: ShareCardChallengeHighlight[] = challenges
    .map((challenge) => {
      const value = getChallengePooledValue(challenge, activeLogs);
      const effectiveTarget = getEffectiveChallengeTarget(challenge, session.mode, groupSize);
      const ratio = getCompletionRatio(value, effectiveTarget);
      const completionPct = Math.round(ratio * 100);
      const progressLabel =
        challenge.type === 'boolean'
          ? value >= 1
            ? 'Validé'
            : 'En cours'
          : `${formatChallengeValue(challenge.type, value, '')} / ${formatChallengeValue(
              challenge.type,
              effectiveTarget,
              challenge.unit,
            )}`;

      return {
        id: challenge.id,
        title: challenge.title,
        progressLabel,
        completionPct,
        completed: ratio >= 1,
      };
    })
    .sort((a, b) => b.completionPct - a.completionPct)
    .slice(0, MAX_SHARE_CARD_HIGHLIGHTS);

  const dateSource = session.ended_at || session.started_at || session.created_at;
  const elapsedSeconds = getSessionElapsedSeconds(session);

  return {
    title: session.title,
    mode: session.mode,
    modeLabel: getSessionModeLabel(session.mode),
    statusLabel: getSessionStatusLabel(session.status),
    dateLabel: formatShortDate(dateSource),
    durationLabel: formatHumanDuration(session.duration_seconds),
    elapsedDurationLabel: formatHumanDuration(elapsedSeconds),
    overallCompletionPct: standings.overallCompletionPct,
    completedChallengesCount: standings.completedChallengesCount,
    totalChallengeInstances: standings.totalChallengeInstances,
    participantsCount: participants.length,
    totalActionsCount: activeLogs.length,
    podium,
    badges,
    photos,
    challengeHighlights,
    fileName: buildShareCardFileName(session.title),
  };
}

// ============================================================================
// Canvas 2D Rendering Helpers
// ============================================================================

const CARD_WIDTH = 1080;
const CARD_PADDING = 56;
const CONTENT_WIDTH = CARD_WIDTH - CARD_PADDING * 2;
const FONT_DISPLAY = '"Space Grotesk", "Inter", system-ui, -apple-system, sans-serif';
const FONT_SANS = '"Inter", system-ui, -apple-system, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = `${text.slice(0, mid).trimEnd()}${ellipsis}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return `${text.slice(0, Math.max(1, low)).trimEnd()}${ellipsis}`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Session RushDéfis'];

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      lines.push(truncateText(ctx, word, maxWidth));
      if (lines.length >= maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length >= maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(truncateText(ctx, rest, maxWidth));
        return lines;
      }
      current = word;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines.slice(0, maxLines);
}

function drawBadgeVectorIcon(
  ctx: CanvasRenderingContext2D,
  icon: SessionBadge['icon'],
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (icon) {
    case 'crown': {
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy + 7);
      ctx.lineTo(cx - 13, cy - 5);
      ctx.lineTo(cx - 5, cy + 1);
      ctx.lineTo(cx, cy - 9);
      ctx.lineTo(cx + 5, cy + 1);
      ctx.lineTo(cx + 13, cy - 5);
      ctx.lineTo(cx + 11, cy + 7);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + 10);
      ctx.lineTo(cx + 10, cy + 10);
      ctx.stroke();
      break;
    }
    case 'flame': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 12);
      ctx.bezierCurveTo(cx + 10, cy - 3, cx + 11, cy + 9, cx, cy + 11);
      ctx.bezierCurveTo(cx - 11, cy + 9, cx - 10, cy - 2, cx - 3, cy - 7);
      ctx.bezierCurveTo(cx - 3, cy - 3, cx - 1, cy - 1, cx, cy - 12);
      ctx.stroke();
      break;
    }
    case 'timer': {
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy + 2);
      ctx.lineTo(cx + 4, cy - 2);
      ctx.moveTo(cx - 4, cy - 11);
      ctx.lineTo(cx + 4, cy - 11);
      ctx.moveTo(cx, cy - 11);
      ctx.lineTo(cx, cy - 8);
      ctx.stroke();
      break;
    }
    case 'camera': {
      drawRoundedRectPath(ctx, cx - 12, cy - 7, 24, 17, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 7);
      ctx.lineTo(cx - 3, cy - 11);
      ctx.lineTo(cx + 3, cy - 11);
      ctx.lineTo(cx + 5, cy - 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + 1.5, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'zap': {
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 12);
      ctx.lineTo(cx - 9, cy + 1);
      ctx.lineTo(cx - 1, cy + 1);
      ctx.lineTo(cx - 3, cy + 12);
      ctx.lineTo(cx + 9, cy - 1);
      ctx.lineTo(cx + 1, cy - 1);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'trophy': {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 10);
      ctx.lineTo(cx + 7, cy - 10);
      ctx.lineTo(cx + 6, cy + 1);
      ctx.arc(cx, cy + 1, 6, 0, Math.PI);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy + 7);
      ctx.lineTo(cx, cy + 11);
      ctx.moveTo(cx - 6, cy + 11);
      ctx.lineTo(cx + 6, cy + 11);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    bg: string;
    border: string;
    color: string;
    font: string;
    px?: number;
    height?: number;
    alignRight?: boolean;
  },
): number {
  const px = options.px ?? 16;
  const height = options.height ?? 36;
  ctx.save();
  ctx.font = options.font;
  const textWidth = ctx.measureText(text).width;
  const pillWidth = textWidth + px * 2;
  const drawX = options.alignRight ? x - pillWidth : x;

  drawRoundedRectPath(ctx, drawX, y, pillWidth, height, height / 2);
  ctx.fillStyle = options.bg;
  ctx.fill();
  ctx.strokeStyle = options.border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = options.color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, drawX + px, y + height / 2 + 0.5);
  ctx.restore();
  return pillWidth;
}

function loadCorsSafeImage(url: string, timeoutMs = 8000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || !url) {
      resolve(null);
      return;
    }

    const img = new Image();
    let settled = false;

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

export interface MosaicLayout {
  cols: number;
  rows: number;
  tileHeight: number;
  gap: number;
  totalHeight: number;
}

export function computeMosaicLayout(photoCount: number): MosaicLayout {
  if (photoCount <= 1) {
    const gap = 16;
    return { cols: 1, rows: 1, tileHeight: 300, gap, totalHeight: 300 };
  }
  if (photoCount === 2) {
    const gap = 16;
    return { cols: 2, rows: 1, tileHeight: 260, gap, totalHeight: 260 };
  }
  if (photoCount === 3) {
    const gap = 16;
    return { cols: 3, rows: 1, tileHeight: 230, gap, totalHeight: 230 };
  }
  if (photoCount === 4) {
    const gap = 16;
    return { cols: 2, rows: 2, tileHeight: 190, gap, totalHeight: 190 * 2 + gap };
  }
  if (photoCount <= 6) {
    const gap = 16;
    const rows = Math.ceil(photoCount / 3);
    const tileHeight = 185;
    return {
      cols: 3,
      rows,
      tileHeight,
      gap,
      totalHeight: rows * tileHeight + Math.max(0, rows - 1) * gap,
    };
  }
  if (photoCount <= 9) {
    const gap = 14;
    const rows = Math.ceil(photoCount / 3);
    const tileHeight = 185;
    return {
      cols: 3,
      rows,
      tileHeight,
      gap,
      totalHeight: rows * tileHeight + Math.max(0, rows - 1) * gap,
    };
  }
  const gap = 14;
  const cols = 3;
  const rows = Math.ceil(photoCount / cols);
  const tileHeight = 175;
  return {
    cols,
    rows,
    tileHeight,
    gap,
    totalHeight: rows * tileHeight + Math.max(0, rows - 1) * gap,
  };
}

async function waitForFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 450)),
    ]);
  } catch {
    // Ignore font readiness errors and fall back to system fonts
  }
}

function drawPhotoTile(
  ctx: CanvasRenderingContext2D,
  item: ShareCardPhotoItem,
  image: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, 20);
  ctx.clip();

  // Base background
  ctx.fillStyle = '#18181b';
  ctx.fillRect(x, y, w, h);

  if (image) {
    try {
      drawCoverImage(ctx, image, x, y, w, h);
    } catch {
      // Fallback placeholder drawn below if image draw throws
      image = null;
    }
  }

  if (!image) {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#18181b');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    drawBadgeVectorIcon(ctx, 'camera', x + w / 2, y + h / 2 - 14, '#52525b');
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.fillStyle = '#71717a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Aperçu indisponible', x + w / 2, y + h / 2 + 18);
  }

  // Bottom readability scrim
  const scrim = ctx.createLinearGradient(x, y + h * 0.35, x, y + h);
  scrim.addColorStop(0, 'rgba(9, 9, 11, 0)');
  scrim.addColorStop(0.6, 'rgba(9, 9, 11, 0.55)');
  scrim.addColorStop(1, 'rgba(9, 9, 11, 0.92)');
  ctx.fillStyle = scrim;
  ctx.fillRect(x, y + h * 0.35, w, h * 0.65);

  // Top-left slot pill (H1..HN)
  drawPill(ctx, item.slotLabel, x + 12, y + 12, {
    bg: 'rgba(9, 9, 11, 0.82)',
    border: 'rgba(16, 185, 129, 0.45)',
    color: '#34d399',
    font: `700 14px ${FONT_MONO}`,
    px: 11,
    height: 28,
  });

  // Caption & author
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 16px ${FONT_SANS}`;
  ctx.fillStyle = '#f4f4f5';
  const captionText = truncateText(ctx, item.caption, w - 28);
  ctx.fillText(captionText, x + 14, y + h - 30);

  ctx.font = `500 13px ${FONT_SANS}`;
  ctx.fillStyle = '#a1a1aa';
  const authorText = truncateText(ctx, `Par ${item.authorName}`, w - 28);
  ctx.fillText(authorText, x + 14, y + h - 12);

  ctx.restore();

  // Crisp subtle tile border
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, 20);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export async function generateShareCardBlob(
  bundle: SessionBundle,
  options?: ShareCardMosaicOptions,
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('La génération de carte bilan nécessite un environnement navigateur.');
  }

  await waitForFontsReady();

  const data = buildShareCardData(bundle, options);
  const loadedImages = await Promise.all(data.photos.map((photo) => loadCorsSafeImage(photo.url)));

  // Measure title wrapping using a lightweight scratch canvas
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  if (!measureCtx) {
    throw new Error('Canvas 2D indisponible sur cet appareil.');
  }
  measureCtx.font = `700 44px ${FONT_DISPLAY}`;
  const titleLines = wrapText(measureCtx, data.title, CONTENT_WIDTH, 2);

  // Pre-calculate exact vertical height so all blocks sit cleanly without overflow
  const headerH = 58;
  const titleBlockH = titleLines.length * 52 + 44;
  const heroH = 188;
  const podiumSectionH = data.podium.length > 0 ? 30 + 168 + 30 : 0;
  const badgeRows = data.badges.length > 0 ? Math.ceil(data.badges.length / 2) : 0;
  const badgeSectionH =
    badgeRows > 0 ? 30 + badgeRows * 96 + Math.max(0, badgeRows - 1) * 16 + 30 : 0;

  let mediaSectionH = 0;
  let mosaicLayout: MosaicLayout | null = null;
  if (data.photos.length > 0) {
    mosaicLayout = computeMosaicLayout(data.photos.length);
    mediaSectionH = 30 + mosaicLayout.totalHeight + 28;
  } else if (data.challengeHighlights.length > 0) {
    mediaSectionH = 30 + (data.challengeHighlights.length * 58 + 28) + 28;
  }

  const footerH = 62;
  const computedHeight =
    52 +
    headerH +
    26 +
    titleBlockH +
    22 +
    heroH +
    30 +
    podiumSectionH +
    badgeSectionH +
    mediaSectionH +
    footerH +
    36;
  const cardHeight = Math.max(1080, Math.min(2200, Math.ceil(computedHeight)));

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = cardHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponible sur cet appareil.');
  }

  // 1. Dark RushDéfis background with subtle emerald/indigo radial glows
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, CARD_WIDTH, cardHeight);

  const glowTopLeft = ctx.createRadialGradient(180, 120, 20, 180, 120, 620);
  glowTopLeft.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
  glowTopLeft.addColorStop(0.55, 'rgba(16, 185, 129, 0.06)');
  glowTopLeft.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = glowTopLeft;
  ctx.fillRect(0, 0, CARD_WIDTH, cardHeight);

  const glowTopRight = ctx.createRadialGradient(
    CARD_WIDTH - 120,
    140,
    20,
    CARD_WIDTH - 120,
    140,
    560,
  );
  glowTopRight.addColorStop(0, 'rgba(99, 102, 241, 0.22)');
  glowTopRight.addColorStop(0.55, 'rgba(99, 102, 241, 0.06)');
  glowTopRight.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = glowTopRight;
  ctx.fillRect(0, 0, CARD_WIDTH, cardHeight);

  const glowBottom = ctx.createRadialGradient(
    CARD_WIDTH / 2,
    cardHeight - 80,
    20,
    CARD_WIDTH / 2,
    cardHeight - 80,
    560,
  );
  glowBottom.addColorStop(0, 'rgba(16, 185, 129, 0.12)');
  glowBottom.addColorStop(1, 'rgba(9, 9, 11, 0)');
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, CARD_WIDTH, cardHeight);

  // Subtle outer frame
  drawRoundedRectPath(ctx, 20, 20, CARD_WIDTH - 40, cardHeight - 40, 32);
  ctx.strokeStyle = 'rgba(63, 63, 70, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  let y = 52;

  // 2. Header: RushDéfis logo mark + mode & status pills
  const logoGrad = ctx.createLinearGradient(CARD_PADDING, y, CARD_PADDING + 52, y + 52);
  logoGrad.addColorStop(0, '#10b981');
  logoGrad.addColorStop(1, '#059669');
  drawRoundedRectPath(ctx, CARD_PADDING, y + 3, 52, 52, 15);
  ctx.fillStyle = logoGrad;
  ctx.fill();
  drawBadgeVectorIcon(ctx, 'zap', CARD_PADDING + 26, y + 29, '#09090b');

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 30px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#fafafa';
  ctx.fillText('RushDéfis', CARD_PADDING + 68, y + 30);

  ctx.font = `700 13px ${FONT_SANS}`;
  ctx.fillStyle = '#34d399';
  ctx.fillText('CARTE BILAN DE SESSION', CARD_PADDING + 68, y + 51);

  const statusWidth = drawPill(ctx, data.statusLabel, CARD_WIDTH - CARD_PADDING, y + 11, {
    bg: data.statusLabel === 'Terminée' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(39, 39, 42, 0.85)',
    border: data.statusLabel === 'Terminée' ? 'rgba(16, 185, 129, 0.45)' : 'rgba(82, 82, 91, 0.7)',
    color: data.statusLabel === 'Terminée' ? '#34d399' : '#d4d4d8',
    font: `600 15px ${FONT_SANS}`,
    px: 16,
    height: 36,
    alignRight: true,
  });

  drawPill(ctx, data.modeLabel, CARD_WIDTH - CARD_PADDING - statusWidth - 10, y + 11, {
    bg: 'rgba(99, 102, 241, 0.16)',
    border: 'rgba(129, 140, 248, 0.4)',
    color: '#c7d2fe',
    font: `600 15px ${FONT_SANS}`,
    px: 16,
    height: 36,
    alignRight: true,
  });

  y += headerH + 26;

  // 3. Session title & metadata line
  ctx.font = `700 44px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#fafafa';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (const line of titleLines) {
    ctx.fillText(line, CARD_PADDING, y + 40);
    y += 52;
  }

  const participantsLabel = `${data.participantsCount} participant${data.participantsCount > 1 ? 's' : ''}`;
  const metaText = `${data.dateLabel}  ·  Durée ${data.durationLabel}  ·  ${participantsLabel}`;
  ctx.font = `500 20px ${FONT_SANS}`;
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText(truncateText(ctx, metaText, CONTENT_WIDTH), CARD_PADDING, y + 26);

  y += 44 + 22;

  // 4. Hero Completion Panel
  drawRoundedRectPath(ctx, CARD_PADDING, y, CONTENT_WIDTH, heroH, 28);
  ctx.fillStyle = 'rgba(24, 24, 27, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(63, 63, 70, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Circular gauge on left
  const gaugeCx = CARD_PADDING + 104;
  const gaugeCy = y + heroH / 2;
  const gaugeR = 62;

  ctx.beginPath();
  ctx.arc(gaugeCx, gaugeCy, gaugeR, 0, Math.PI * 2);
  ctx.strokeStyle = '#27272a';
  ctx.lineWidth = 13;
  ctx.stroke();

  const progressRatio = Math.max(0, Math.min(1, data.overallCompletionPct / 100));
  if (progressRatio > 0) {
    ctx.beginPath();
    ctx.arc(gaugeCx, gaugeCy, gaugeR, -Math.PI / 2, -Math.PI / 2 + progressRatio * Math.PI * 2);
    ctx.strokeStyle = data.overallCompletionPct >= 100 ? '#34d399' : '#10b981';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 32px ${FONT_MONO}`;
  ctx.fillStyle = '#fafafa';
  ctx.fillText(`${data.overallCompletionPct}%`, gaugeCx, gaugeCy - 6);
  ctx.font = `700 11px ${FONT_SANS}`;
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText('COMPLÉTION', gaugeCx, gaugeCy + 20);

  // Right side hero stats
  const heroTextX = CARD_PADDING + 204;
  const heroTextMaxW = CONTENT_WIDTH - 236;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = `700 14px ${FONT_SANS}`;
  ctx.fillStyle = '#34d399';
  ctx.fillText('OBJECTIFS VALIDÉS', heroTextX, y + 48);

  ctx.font = `700 34px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#fafafa';
  const objectivesHeadline = `${data.completedChallengesCount} / ${data.totalChallengeInstances} défi${data.totalChallengeInstances > 1 ? 's' : ''} atteint${data.completedChallengesCount > 1 ? 's' : ''}`;
  ctx.fillText(truncateText(ctx, objectivesHeadline, heroTextMaxW), heroTextX, y + 92);

  // Progress bar
  const barY = y + 114;
  drawRoundedRectPath(ctx, heroTextX, barY, heroTextMaxW, 10, 5);
  ctx.fillStyle = '#27272a';
  ctx.fill();
  if (progressRatio > 0) {
    const fillW = Math.max(12, heroTextMaxW * progressRatio);
    const barGrad = ctx.createLinearGradient(heroTextX, barY, heroTextX + fillW, barY);
    barGrad.addColorStop(0, '#10b981');
    barGrad.addColorStop(1, '#6366f1');
    drawRoundedRectPath(ctx, heroTextX, barY, fillW, 10, 5);
    ctx.fillStyle = barGrad;
    ctx.fill();
  }

  // Secondary stat line
  const actionsLabel = `${data.totalActionsCount} action${data.totalActionsCount > 1 ? 's' : ''}`;
  const elapsedLabel = `Temps joué : ${data.elapsedDurationLabel}`;
  const photosCountLabel = `${data.photos.length} photo${data.photos.length > 1 ? 's' : ''}`;
  ctx.font = `500 16px ${FONT_SANS}`;
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText(
    truncateText(ctx, `${actionsLabel}  ·  ${elapsedLabel}  ·  ${photosCountLabel}`, heroTextMaxW),
    heroTextX,
    y + 156,
  );

  y += heroH + 30;

  // 5. Podium Top 3
  if (data.podium.length > 0) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.fillStyle = '#a1a1aa';
    ctx.fillText('PODIUM DE LA SESSION', CARD_PADDING, y + 16);
    y += 30;

    const podiumGap = 18;
    const cols = data.podium.length;
    const cardW = (CONTENT_WIDTH - podiumGap * (cols - 1)) / cols;
    const cardH = 168;

    const rankStyles = {
      1: {
        label: '#1 OR',
        accent: '#fbbf24',
        border: 'rgba(245, 158, 11, 0.45)',
        bg: 'rgba(245, 158, 11, 0.08)',
        avatarBg: 'rgba(245, 158, 11, 0.2)',
      },
      2: {
        label: '#2 ARGENT',
        accent: '#e4e4e7',
        border: 'rgba(161, 161, 170, 0.35)',
        bg: 'rgba(24, 24, 27, 0.88)',
        avatarBg: 'rgba(161, 161, 170, 0.2)',
      },
      3: {
        label: '#3 BRONZE',
        accent: '#fb923c',
        border: 'rgba(251, 146, 60, 0.35)',
        bg: 'rgba(24, 24, 27, 0.88)',
        avatarBg: 'rgba(251, 146, 60, 0.2)',
      },
    } as const;

    data.podium.forEach((entry, idx) => {
      const style = rankStyles[entry.rank];
      const cx = CARD_PADDING + idx * (cardW + podiumGap);

      drawRoundedRectPath(ctx, cx, y, cardW, cardH, 22);
      ctx.fillStyle = style.bg;
      ctx.fill();
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Medal pill
      drawPill(ctx, style.label, cx + 18, y + 18, {
        bg: 'rgba(9, 9, 11, 0.72)',
        border: style.border,
        color: style.accent,
        font: `700 13px ${FONT_MONO}`,
        px: 12,
        height: 28,
      });

      // Avatar initials circle
      const avX = cx + cardW - 38;
      const avY = y + 32;
      ctx.beginPath();
      ctx.arc(avX, avY, 20, 0, Math.PI * 2);
      ctx.fillStyle = style.avatarBg;
      ctx.fill();
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = `700 14px ${FONT_DISPLAY}`;
      ctx.fillStyle = style.accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(entry.initials, avX, avY + 0.5);

      // Player name & optional team
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `700 24px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#fafafa';
      ctx.fillText(truncateText(ctx, entry.displayName, cardW - 36), cx + 18, y + 88);

      if (entry.teamName) {
        ctx.font = `600 14px ${FONT_SANS}`;
        ctx.fillStyle = '#a5b4fc';
        ctx.fillText(truncateText(ctx, entry.teamName, cardW - 36), cx + 18, y + 110);
      }

      // Bottom points + completion
      ctx.font = `700 24px ${FONT_MONO}`;
      ctx.fillStyle = style.accent;
      ctx.fillText(`${entry.points} pts`, cx + 18, y + 148);

      ctx.textAlign = 'right';
      ctx.font = `700 18px ${FONT_MONO}`;
      ctx.fillStyle = '#34d399';
      ctx.fillText(`${entry.completionPct}%`, cx + cardW - 18, y + 148);
    });

    y += cardH + 30;
  }

  // 6. Badges marquants (up to 4)
  if (data.badges.length > 0) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.fillStyle = '#a1a1aa';
    ctx.fillText('TROPHÉES & PERFORMANCES', CARD_PADDING, y + 16);
    y += 30;

    const badgeGap = 16;
    const cols = data.badges.length === 1 ? 1 : 2;
    const badgeW = (CONTENT_WIDTH - badgeGap * (cols - 1)) / cols;
    const badgeH = 96;

    data.badges.forEach((badge, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = CARD_PADDING + col * (badgeW + badgeGap);
      const by = y + row * (badgeH + badgeGap);

      drawRoundedRectPath(ctx, bx, by, badgeW, badgeH, 20);
      ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(63, 63, 70, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Icon container
      drawRoundedRectPath(ctx, bx + 16, by + 22, 52, 52, 14);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawBadgeVectorIcon(ctx, badge.icon, bx + 42, by + 48, '#fcd34d');

      const textX = bx + 84;
      const textMaxW = badgeW - 102;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      ctx.font = `700 12px ${FONT_SANS}`;
      ctx.fillStyle = '#fcd34d';
      ctx.fillText(truncateText(ctx, badge.title.toUpperCase(), textMaxW), textX, by + 33);

      ctx.font = `700 20px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#fafafa';
      ctx.fillText(truncateText(ctx, badge.userName, textMaxW), textX, by + 58);

      ctx.font = `700 15px ${FONT_MONO}`;
      ctx.fillStyle = '#34d399';
      ctx.fillText(truncateText(ctx, badge.metricLabel, textMaxW), textX, by + 80);
    });

    y += badgeRows * badgeH + Math.max(0, badgeRows - 1) * badgeGap + 30;
  }

  // 7. Photo Mosaic OR Challenge Highlights Fallback
  if (data.photos.length > 0 && mosaicLayout) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.fillStyle = '#a1a1aa';
    ctx.fillText('MOSAÏQUE SOUVENIRS', CARD_PADDING, y + 16);

    ctx.textAlign = 'right';
    ctx.font = `700 14px ${FONT_MONO}`;
    ctx.fillStyle = '#34d399';
    ctx.fillText(
      `${data.photos.length} cliché${data.photos.length > 1 ? 's' : ''}`,
      CARD_WIDTH - CARD_PADDING,
      y + 16,
    );
    y += 30;

    const { cols, tileHeight, gap } = mosaicLayout;
    const tileW = (CONTENT_WIDTH - gap * (cols - 1)) / cols;

    data.photos.forEach((photo, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const px = CARD_PADDING + col * (tileW + gap);
      const py = y + row * (tileHeight + gap);
      drawPhotoTile(ctx, photo, loadedImages[idx] ?? null, px, py, tileW, tileHeight);
    });

    y += mosaicLayout.totalHeight + 28;
  } else if (data.challengeHighlights.length > 0) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.fillStyle = '#a1a1aa';
    ctx.fillText('TEMPS FORTS DES DÉFIS', CARD_PADDING, y + 16);

    ctx.textAlign = 'right';
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.fillStyle = '#71717a';
    ctx.fillText('Session sans photo', CARD_WIDTH - CARD_PADDING, y + 16);
    y += 30;

    const boxH = data.challengeHighlights.length * 58 + 28;
    drawRoundedRectPath(ctx, CARD_PADDING, y, CONTENT_WIDTH, boxH, 24);
    ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(63, 63, 70, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    data.challengeHighlights.forEach((item, idx) => {
      const rowY = y + 20 + idx * 58;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `600 18px ${FONT_SANS}`;
      ctx.fillStyle = '#f4f4f5';
      ctx.fillText(
        truncateText(ctx, item.title, CONTENT_WIDTH - 240),
        CARD_PADDING + 24,
        rowY + 18,
      );

      ctx.textAlign = 'right';
      ctx.font = `700 16px ${FONT_MONO}`;
      ctx.fillStyle = item.completed ? '#34d399' : '#d4d4d8';
      ctx.fillText(item.progressLabel, CARD_WIDTH - CARD_PADDING - 24, rowY + 18);

      const barW = CONTENT_WIDTH - 48;
      drawRoundedRectPath(ctx, CARD_PADDING + 24, rowY + 30, barW, 8, 4);
      ctx.fillStyle = '#27272a';
      ctx.fill();

      if (item.completionPct > 0) {
        const fillW = Math.max(10, (barW * Math.min(100, item.completionPct)) / 100);
        drawRoundedRectPath(ctx, CARD_PADDING + 24, rowY + 30, fillW, 8, 4);
        ctx.fillStyle = item.completed ? '#10b981' : '#6366f1';
        ctx.fill();
      }
    });

    y += boxH + 28;
  }

  // 8. Footer anchored near the bottom
  const footerY = cardHeight - 76;
  ctx.beginPath();
  ctx.moveTo(CARD_PADDING, footerY);
  ctx.lineTo(CARD_WIDTH - CARD_PADDING, footerY);
  ctx.strokeStyle = 'rgba(63, 63, 70, 0.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `500 18px ${FONT_SANS}`;
  ctx.fillStyle = '#71717a';
  ctx.fillText('Généré avec RushDéfis · Défis chronométrés entre amis', CARD_PADDING, footerY + 36);

  ctx.textAlign = 'right';
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillStyle = '#34d399';
  ctx.fillText('#RushDéfis', CARD_WIDTH - CARD_PADDING, footerY + 36);

  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Impossible de générer le fichier PNG.'));
          return;
        }
        resolve(blob);
      }, 'image/png');
    } catch {
      reject(new Error("Impossible d'exporter l'image PNG depuis le navigateur."));
    }
  });
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export function canNativeSharePng(): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' ||
    typeof File === 'undefined'
  ) {
    return false;
  }

  try {
    const probe = new File([new Uint8Array([0])], 'probe.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function downloadSessionCard(
  bundle: SessionBundle,
  existingBlob?: Blob,
  options?: ShareCardMosaicOptions,
): Promise<void> {
  const blob = existingBlob ?? (await generateShareCardBlob(bundle, options));
  const fileName = buildShareCardFileName(bundle.session.title);
  triggerBlobDownload(blob, fileName);
}

export async function shareOrDownloadSessionCard(
  bundle: SessionBundle,
  existingBlob?: Blob,
  options?: ShareCardMosaicOptions,
): Promise<'shared' | 'downloaded'> {
  const blob = existingBlob ?? (await generateShareCardBlob(bundle, options));
  const fileName = buildShareCardFileName(bundle.session.title);

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    typeof File !== 'undefined'
  ) {
    const file = new File([blob], fileName, { type: 'image/png' });
    let canShareFiles: boolean;
    try {
      canShareFiles = navigator.canShare({ files: [file] });
    } catch {
      canShareFiles = false;
    }

    if (canShareFiles) {
      const data = buildShareCardData(bundle, options);
      try {
        await navigator.share({
          files: [file],
          title: `Bilan RushDéfis — ${data.title}`,
          text: `${data.title} : ${data.overallCompletionPct}% de complétion (${data.completedChallengesCount}/${data.totalChallengeInstances} objectifs validés) !`,
        });
        return 'shared';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        // Fallback gracieux vers le téléchargement PNG si le partage natif échoue
      }
    }
  }

  triggerBlobDownload(blob, fileName);
  return 'downloaded';
}
