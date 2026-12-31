import { describe, expect, it } from 'vitest';
import type { Challenge, ProgressLog, Session } from '../types';
import { buildPhotoSlotTimeline, sortPhotosChronologically } from './photoTimeline';

const start = '2026-12-30T10:00:00Z';

const baseSession: Session = {
  id: 's1',
  host_id: 'u1',
  title: 'Marathon 10h',
  description: null,
  mode: 'coop',
  status: 'active',
  duration_seconds: 10 * 3600,
  started_at: start,
  paused_at: null,
  ended_at: null,
  elapsed_seconds_before_pause: 0,
  invite_code: 'RUSH-10H0',
  is_template: false,
  created_at: start,
};

const photoChallenge: Challenge = {
  id: 'c-photo',
  session_id: 's1',
  exercise_id: null,
  title: '1 photo / heure',
  category: 'fun',
  scope: 'collective',
  type: 'photo_periodic',
  target_value: 5,
  unit: 'photos',
  quick_steps: [1],
  points: 100,
  interval_minutes: 60,
  sort_order: 0,
  created_at: start,
};

describe('photoTimeline', () => {
  it('sorts active photos by slot_index then created_at and ignores soft-deleted logs', () => {
    const logs: ProgressLog[] = [
      {
        id: 'p3',
        session_id: 's1',
        challenge_id: 'c-photo',
        user_id: 'u1',
        delta_value: 1,
        slot_index: 3,
        note: 'H3',
        photo_path: 'h3.webp',
        created_at: '2026-12-30T12:15:00Z',
        deleted_at: null,
      },
      {
        id: 'p1-deleted',
        session_id: 's1',
        challenge_id: 'c-photo',
        user_id: 'u1',
        delta_value: 1,
        slot_index: 1,
        note: 'Deleted',
        photo_path: 'h1-del.webp',
        created_at: '2026-12-30T10:10:00Z',
        deleted_at: '2026-12-30T10:11:00Z',
      },
      {
        id: 'p1',
        session_id: 's1',
        challenge_id: 'c-photo',
        user_id: 'u2',
        delta_value: 1,
        slot_index: 1,
        note: 'H1',
        photo_path: 'h1.webp',
        created_at: '2026-12-30T10:20:00Z',
        deleted_at: null,
      },
    ];

    expect(sortPhotosChronologically(logs).map((l) => l.id)).toEqual(['p1', 'p3']);
  });

  it('builds slot timeline with filled, missed, current and upcoming statuses', () => {
    // 2h30 elapsed -> current slot is H3
    const nowMs = new Date('2026-12-30T12:30:00Z').getTime();
    const logs: ProgressLog[] = [
      {
        id: 'p1',
        session_id: 's1',
        challenge_id: 'c-photo',
        user_id: 'u1',
        delta_value: 1,
        slot_index: 1,
        note: 'Départ',
        photo_path: 'h1.webp',
        created_at: '2026-12-30T10:15:00Z',
        deleted_at: null,
      },
    ];

    const timeline = buildPhotoSlotTimeline(baseSession, photoChallenge, logs, nowMs);
    expect(timeline.map((t) => `${t.slot}:${t.status}`)).toEqual([
      '1:filled',
      '2:missed',
      '3:current',
      '4:upcoming',
      '5:upcoming',
    ]);
  });
});
