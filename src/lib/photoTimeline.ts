import type { Challenge, ProgressLog, Session } from '../types';
import { getActiveLogs, getCurrentPhotoSlot } from './stats';

export type PhotoSlotStatus = 'filled' | 'current' | 'missed' | 'upcoming';

export interface PhotoSlotTimelineEntry {
  slot: number;
  status: PhotoSlotStatus;
  log: ProgressLog | null;
}

export function sortPhotosChronologically(logs: ProgressLog[]): ProgressLog[] {
  return getActiveLogs(logs)
    .filter((l) => Boolean(l.photo_url || l.photo_path))
    .sort((a, b) => {
      const slotA = a.slot_index ?? Number.MAX_SAFE_INTEGER;
      const slotB = b.slot_index ?? Number.MAX_SAFE_INTEGER;
      if (slotA !== slotB) return slotA - slotB;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
}

export function buildPhotoSlotTimeline(
  session: Session,
  challenge: Challenge,
  logs: ProgressLog[],
  nowMs = Date.now(),
): PhotoSlotTimelineEntry[] {
  const totalSlots = Math.max(1, Math.min(100, Math.round(challenge.target_value)));
  const currentSlot = getCurrentPhotoSlot(session, challenge, nowMs);
  const activeChallengePhotos = sortPhotosChronologically(
    logs.filter((l) => l.challenge_id === challenge.id),
  );

  const bySlot = new Map<number, ProgressLog>();
  for (const photo of activeChallengePhotos) {
    if (photo.slot_index !== null && !bySlot.has(photo.slot_index)) {
      bySlot.set(photo.slot_index, photo);
    }
  }

  return Array.from({ length: totalSlots }, (_, idx) => {
    const slot = idx + 1;
    const log = bySlot.get(slot) || null;
    if (log) {
      return { slot, status: 'filled', log };
    }
    if (session.status === 'completed') {
      return { slot, status: 'missed', log: null };
    }
    if (session.status === 'waiting') {
      return { slot, status: 'upcoming', log: null };
    }
    if (slot < currentSlot) {
      return { slot, status: 'missed', log: null };
    }
    if (slot === currentSlot) {
      return { slot, status: 'current', log: null };
    }
    return { slot, status: 'upcoming', log: null };
  });
}
