import type { SessionBadge, SessionMode } from '../../types';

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

export interface MosaicLayout {
  cols: number;
  rows: number;
  tileHeight: number;
  gap: number;
  totalHeight: number;
}
