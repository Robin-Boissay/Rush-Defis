import type { SessionBadge } from '../../types';
import type { ShareCardPhotoItem } from './types';

export const CARD_WIDTH = 1080;
export const CARD_PADDING = 56;
export const CONTENT_WIDTH = CARD_WIDTH - CARD_PADDING * 2;
export const FONT_DISPLAY = '"Space Grotesk", "Inter", system-ui, -apple-system, sans-serif';
export const FONT_SANS = '"Inter", system-ui, -apple-system, sans-serif';
export const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

export function drawRoundedRectPath(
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

export function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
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

export function wrapText(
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

export function drawBadgeVectorIcon(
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

export function drawPill(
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

export function loadCorsSafeImage(url: string, timeoutMs = 8000): Promise<HTMLImageElement | null> {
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

export function drawCoverImage(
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

export async function waitForFontsReady(): Promise<void> {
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

export function drawPhotoTile(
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
