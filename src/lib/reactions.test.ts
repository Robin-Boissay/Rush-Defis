import { describe, expect, it } from 'vitest';
import type { ProgressLog, ProgressLogReaction, SessionParticipant } from '../types';
import { filterActivityLogs, summarizeLogReactions } from './reactions';

const now = '2026-12-30T10:00:00Z';

const participants: SessionParticipant[] = [
  {
    id: 'p1',
    session_id: 's1',
    user_id: 'u1',
    team_name: null,
    role: 'host',
    joined_at: now,
    profile: { id: 'u1', display_name: 'Alex', avatar_url: null, friend_code: 'ALEX#1', created_at: now },
  },
  {
    id: 'p2',
    session_id: 's1',
    user_id: 'u2',
    team_name: null,
    role: 'member',
    joined_at: now,
    profile: { id: 'u2', display_name: 'Lucas', avatar_url: null, friend_code: 'LUCA#2', created_at: now },
  },
];

describe('reactions & activity feed filters', () => {
  it('summarizes reactions per emoji preserving display order and user flag', () => {
    const reactions: ProgressLogReaction[] = [
      { id: 'r1', session_id: 's1', log_id: 'l1', user_id: 'u2', emoji: '👏', created_at: now },
      { id: 'r2', session_id: 's1', log_id: 'l1', user_id: 'u1', emoji: '🔥', created_at: now },
      { id: 'r3', session_id: 's1', log_id: 'l1', user_id: 'u2', emoji: '🔥', created_at: now },
      { id: 'r4', session_id: 's1', log_id: 'l2', user_id: 'u1', emoji: '🏆', created_at: now },
    ];

    const summary = summarizeLogReactions('l1', reactions, 'u1', participants);
    expect(summary).toHaveLength(2);
    expect(summary[0]).toEqual({
      emoji: '🔥',
      count: 2,
      reactedByMe: true,
      authorNames: ['Toi', 'Lucas'],
    });
    expect(summary[1]).toEqual({
      emoji: '👏',
      count: 1,
      reactedByMe: false,
      authorNames: ['Lucas'],
    });
  });

  it('filters activity logs by user, challenge, photos, notes and ignores soft-deleted logs', () => {
    const logs: ProgressLog[] = [
      {
        id: 'l1',
        session_id: 's1',
        challenge_id: 'c1',
        user_id: 'u1',
        delta_value: 20,
        slot_index: null,
        note: 'Grosse série !',
        photo_path: null,
        created_at: now,
        deleted_at: null,
      },
      {
        id: 'l2',
        session_id: 's1',
        challenge_id: 'c2',
        user_id: 'u2',
        delta_value: 1,
        slot_index: 1,
        note: null,
        photo_path: 'data:image/svg+xml,...',
        photo_url: 'data:image/svg+xml,...',
        created_at: now,
        deleted_at: null,
      },
      {
        id: 'l3-deleted',
        session_id: 's1',
        challenge_id: 'c1',
        user_id: 'u1',
        delta_value: 50,
        slot_index: null,
        note: 'Annulé',
        photo_path: null,
        created_at: now,
        deleted_at: now,
      },
    ];

    expect(
      filterActivityLogs(logs, { userId: 'all', challengeId: 'all', photosOnly: false, notesOnly: false }).map(
        (l) => l.id,
      ),
    ).toEqual(['l1', 'l2']);

    expect(
      filterActivityLogs(logs, { userId: 'u1', challengeId: 'all', photosOnly: false, notesOnly: true }).map(
        (l) => l.id,
      ),
    ).toEqual(['l1']);

    expect(
      filterActivityLogs(logs, { userId: 'all', challengeId: 'c2', photosOnly: true, notesOnly: false }).map(
        (l) => l.id,
      ),
    ).toEqual(['l2']);
  });
});
