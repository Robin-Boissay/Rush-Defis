import type { SessionBundle, SessionMode, SessionStatus } from '../../types';
import { formatChallengeValue, formatHumanDuration, formatShortDate, getInitials } from '../format';
import {
  computeCoopContributionShares,
  computeSessionBadges,
  computeStandings,
  getActiveLogs,
  getChallengePooledValue,
  getCompletionRatio,
  getEffectiveChallengeTarget,
  getParticipantName,
  getSessionElapsedSeconds,
  type CoopContributionEntry,
} from '../stats';
import {
  MAX_SHARE_CARD_BADGES,
  MAX_SHARE_CARD_HIGHLIGHTS,
  MAX_SHARE_CARD_PHOTOS,
  MAX_SHARE_CARD_PODIUM,
  SHARE_CARD_MOSAIC_TEMPLATES,
  type MosaicLayout,
  type ShareCardChallengeHighlight,
  type ShareCardData,
  type ShareCardMosaicOptions,
  type ShareCardMosaicTemplate,
  type ShareCardPhotoItem,
  type ShareCardPodiumEntry,
} from './types';

const shareCardCoopShares = new WeakMap<ShareCardData, Map<string, CoopContributionEntry>>();

export function getShareCardCoopEntry(
  data: ShareCardData,
  userId: string,
): CoopContributionEntry | undefined {
  return shareCardCoopShares.get(data)?.get(userId);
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
  const isCoop = session.mode === 'coop';
  const coopShares = isCoop ? computeCoopContributionShares(standings.participants) : null;
  const orderedParticipants = isCoop
    ? [...standings.participants].sort(
        (a, b) =>
          (coopShares?.get(b.userId)?.sharePct ?? 0) - (coopShares?.get(a.userId)?.sharePct ?? 0),
      )
    : standings.participants;

  const podium: ShareCardPodiumEntry[] = orderedParticipants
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

  const badges = allBadges
    .map((badge) => {
      if (!isCoop || badge.id !== 'mvp') return badge;
      const share = coopShares?.get(badge.userId);
      return {
        ...badge,
        title: 'Moteur du groupe',
        description: "Plus forte contribution à l'effort collectif",
        metricLabel: share
          ? `${share.sharePct}% de l'effort`
          : `${orderedParticipants[0]?.completionPct ?? 0}%`,
      };
    })
    .slice(0, MAX_SHARE_CARD_BADGES);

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
  const isTimeRace = session.mode === 'competitive_solo' && session.ranking_rule === 'time';

  const cardData: ShareCardData = {
    title: session.title,
    mode: session.mode,
    modeLabel: isTimeRace ? 'Solo · Au chrono' : getSessionModeLabel(session.mode),
    statusLabel: getSessionStatusLabel(session.status),
    dateLabel: formatShortDate(dateSource),
    durationLabel:
      session.duration_seconds > 0
        ? formatHumanDuration(session.duration_seconds)
        : 'Chrono libre',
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

  if (coopShares) {
    shareCardCoopShares.set(cardData, coopShares);
  }

  return cardData;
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
