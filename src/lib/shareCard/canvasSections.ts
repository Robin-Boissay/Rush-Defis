import {
  CARD_PADDING,
  CARD_WIDTH,
  CONTENT_WIDTH,
  FONT_DISPLAY,
  FONT_MONO,
  FONT_SANS,
  drawBadgeVectorIcon,
  drawPhotoTile,
  drawPill,
  drawRoundedRectPath,
  truncateText,
} from './canvasPrimitives';
import { getShareCardCoopEntry } from './data';
import type { MosaicLayout, ShareCardData } from './types';

export function drawCardBackground(ctx: CanvasRenderingContext2D, cardHeight: number): void {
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
}

export function drawCardHeader(
  ctx: CanvasRenderingContext2D,
  data: ShareCardData,
  y: number,
  headerH: number,
): number {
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

  return y + headerH + 26;
}

export function drawTitleAndMeta(
  ctx: CanvasRenderingContext2D,
  data: ShareCardData,
  titleLines: string[],
  startY: number,
): number {
  let y = startY;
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

  return y + 44 + 22;
}

export function drawHeroCompletionPanel(
  ctx: CanvasRenderingContext2D,
  data: ShareCardData,
  y: number,
  heroH: number,
): number {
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

  return y + heroH + 30;
}

export function drawPodiumSection(
  ctx: CanvasRenderingContext2D,
  data: ShareCardData,
  startY: number,
): number {
  if (data.podium.length === 0) return startY;

  let y = startY;
  const isCoop = data.mode === 'coop';
  const fallbackCoopTotal = isCoop
    ? data.podium.reduce((acc, item) => acc + Math.max(0, item.points), 0)
    : 0;
  // 5. Podium Top 3
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 15px ${FONT_SANS}`;
  ctx.fillStyle = '#a1a1aa';
  ctx.fillText(isCoop ? 'MEILLEURS CONTRIBUTEURS' : 'PODIUM DE LA SESSION', CARD_PADDING, y + 16);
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
    const coopEntry = isCoop ? getShareCardCoopEntry(data, entry.userId) : undefined;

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

    // Player name & optional team or coop volume
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 24px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#fafafa';
    ctx.fillText(truncateText(ctx, entry.displayName, cardW - 36), cx + 18, y + 88);

    if (isCoop && coopEntry) {
      ctx.font = `500 14px ${FONT_SANS}`;
      ctx.fillStyle = '#a1a1aa';
      ctx.fillText(truncateText(ctx, coopEntry.volumeLabel, cardW - 36), cx + 18, y + 112);
    } else if (!isCoop && entry.teamName) {
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillStyle = '#a5b4fc';
      ctx.fillText(truncateText(ctx, entry.teamName, cardW - 36), cx + 18, y + 110);
    }

    // Bottom metric: contribution share in coop, points + completion in competitive
    if (isCoop) {
      const sharePct =
        coopEntry?.sharePct ??
        (fallbackCoopTotal > 0
          ? Math.round((Math.max(0, entry.points) / fallbackCoopTotal) * 100)
          : 0);
      ctx.font = `700 24px ${FONT_MONO}`;
      ctx.fillStyle = style.accent;
      ctx.fillText(`${sharePct}%`, cx + 18, y + 148);

      ctx.textAlign = 'right';
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillStyle = '#34d399';
      ctx.fillText('de l’effort', cx + cardW - 18, y + 148);
    } else {
      ctx.font = `700 24px ${FONT_MONO}`;
      ctx.fillStyle = style.accent;
      ctx.fillText(`${entry.points} pts`, cx + 18, y + 148);

      ctx.textAlign = 'right';
      ctx.font = `700 18px ${FONT_MONO}`;
      ctx.fillStyle = '#34d399';
      ctx.fillText(`${entry.completionPct}%`, cx + cardW - 18, y + 148);
    }
  });

  return y + cardH + 30;
}

export function drawBadgesSection(
  ctx: CanvasRenderingContext2D,
  data: ShareCardData,
  startY: number,
  badgeRows: number,
): number {
  if (data.badges.length === 0) return startY;

  let y = startY;
  // 6. Badges marquants (up to 4)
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

  return y + badgeRows * badgeH + Math.max(0, badgeRows - 1) * badgeGap + 30;
}

export function drawMediaOrHighlightsSection(
  ctx: CanvasRenderingContext2D,
  data: ShareCardData,
  mosaicLayout: MosaicLayout | null,
  loadedImages: (HTMLImageElement | null)[],
  startY: number,
): number {
  let y = startY;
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

    return y + mosaicLayout.totalHeight + 28;
  }

  if (data.challengeHighlights.length > 0) {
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

    return y + boxH + 28;
  }

  return y;
}

export function drawCardFooter(ctx: CanvasRenderingContext2D, cardHeight: number): void {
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
}
