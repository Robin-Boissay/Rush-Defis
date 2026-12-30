import type { ProgressLog, ProgressLogReaction, ReactionEmoji, SessionParticipant } from '../types';
import { getParticipantName } from './stats';

export const REACTION_EMOJIS: readonly { emoji: ReactionEmoji; label: string }[] = [
  { emoji: '🔥', label: 'En feu' },
  { emoji: '💪', label: 'Costaud' },
  { emoji: '👏', label: 'Bravo' },
  { emoji: '🏆', label: 'Légendaire' },
  { emoji: '😂', label: 'Fou rire' },
];

export interface ReactionSummaryItem {
  emoji: ReactionEmoji;
  count: number;
  reactedByMe: boolean;
  authorNames: string[];
}

export function summarizeLogReactions(
  logId: string,
  reactions: ProgressLogReaction[],
  currentUserId: string,
  participants: SessionParticipant[],
): ReactionSummaryItem[] {
  const forLog = reactions.filter((r) => r.log_id === logId);
  if (forLog.length === 0) return [];

  const byEmoji = new Map<ReactionEmoji, ProgressLogReaction[]>();
  for (const r of forLog) {
    const list = byEmoji.get(r.emoji) || [];
    list.push(r);
    byEmoji.set(r.emoji, list);
  }

  return REACTION_EMOJIS.map((item) => item.emoji)
    .filter((emoji) => byEmoji.has(emoji))
    .map((emoji) => {
      const entries = byEmoji.get(emoji)!;
      return {
        emoji,
        count: entries.length,
        reactedByMe: entries.some((e) => e.user_id === currentUserId),
        authorNames: entries.map((e) =>
          e.user_id === currentUserId ? 'Toi' : getParticipantName(participants, e.user_id),
        ),
      };
    });
}

export interface ActivityFeedFilters {
  userId: string; // 'all' or specific user_id
  challengeId: string; // 'all' or specific challenge_id
  photosOnly: boolean;
  notesOnly: boolean;
}

export function filterActivityLogs(
  logs: ProgressLog[],
  filters: ActivityFeedFilters,
): ProgressLog[] {
  return logs.filter((log) => {
    if (log.deleted_at) return false;
    if (filters.userId !== 'all' && log.user_id !== filters.userId) return false;
    if (filters.challengeId !== 'all' && log.challenge_id !== filters.challengeId) return false;
    if (filters.photosOnly && !log.photo_url && !log.photo_path) return false;
    if (filters.notesOnly && !log.note?.trim()) return false;
    return true;
  });
}
