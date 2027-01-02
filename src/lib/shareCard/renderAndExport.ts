import type { SessionBundle } from '../../types';
import {
  CARD_WIDTH,
  CONTENT_WIDTH,
  FONT_DISPLAY,
  loadCorsSafeImage,
  waitForFontsReady,
  wrapText,
} from './canvasPrimitives';
import {
  drawBadgesSection,
  drawCardBackground,
  drawCardFooter,
  drawCardHeader,
  drawHeroCompletionPanel,
  drawMediaOrHighlightsSection,
  drawPodiumSection,
  drawTitleAndMeta,
} from './canvasSections';
import { buildShareCardData, buildShareCardFileName, computeMosaicLayout } from './data';
import type { MosaicLayout, ShareCardMosaicOptions } from './types';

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

  drawCardBackground(ctx, cardHeight);

  let y = 52;
  y = drawCardHeader(ctx, data, y, headerH);
  y = drawTitleAndMeta(ctx, data, titleLines, y);
  y = drawHeroCompletionPanel(ctx, data, y, heroH);
  y = drawPodiumSection(ctx, data, y);
  y = drawBadgesSection(ctx, data, y, badgeRows);
  drawMediaOrHighlightsSection(ctx, data, mosaicLayout, loadedImages, y);
  drawCardFooter(ctx, cardHeight);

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
