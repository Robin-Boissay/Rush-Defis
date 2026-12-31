import { describe, expect, it } from 'vitest';
import type { SessionBundle } from '../types';
import {
  MAX_SHARE_CARD_BADGES,
  MAX_SHARE_CARD_PHOTOS,
  MAX_SHARE_CARD_PODIUM,
  buildShareCardData,
  buildShareCardFileName,
  getSessionModeLabel,
  slugifySessionTitle,
} from './shareCard';

function makeShareBundle(overrides?: Partial<SessionBundle>): SessionBundle {
  const start = '2026-10-18T09:00:00Z';
  const base: SessionBundle = {
    session: {
      id: 's-share',
      host_id: 'u1',
      title: 'Marathon Automne — 10h !',
      description: null,
      mode: 'coop',
      status: 'completed',
      duration_seconds: 10 * 3600,
      started_at: start,
      paused_at: null,
      ended_at: '2026-10-18T19:00:00Z',
      elapsed_seconds_before_pause: 0,
      invite_code: 'RUSH-CARD',
      is_template: false,
      created_at: start,
    },
    participants: [
      {
        id: 'p1',
        session_id: 's-share',
        user_id: 'u1',
        team_name: null,
        role: 'host',
        joined_at: start,
        profile: {
          id: 'u1',
          display_name: 'Alex',
          avatar_url: null,
          friend_code: 'ALEX#0001',
          created_at: start,
        },
      },
      {
        id: 'p2',
        session_id: 's-share',
        user_id: 'u2',
        team_name: null,
        role: 'member',
        joined_at: start,
        profile: {
          id: 'u2',
          display_name: 'Emma',
          avatar_url: null,
          friend_code: 'EMMA#0002',
          created_at: start,
        },
      },
      {
        id: 'p3',
        session_id: 's-share',
        user_id: 'u3',
        team_name: null,
        role: 'member',
        joined_at: start,
        profile: {
          id: 'u3',
          display_name: 'Lucas',
          avatar_url: null,
          friend_code: 'LUCA#0003',
          created_at: start,
        },
      },
      {
        id: 'p4',
        session_id: 's-share',
        user_id: 'u4',
        team_name: null,
        role: 'member',
        joined_at: start,
        profile: {
          id: 'u4',
          display_name: 'Hugo',
          avatar_url: null,
          friend_code: 'HUGO#0004',
          created_at: start,
        },
      },
    ],
    challenges: [
      {
        id: 'c-pompes',
        session_id: 's-share',
        exercise_id: 'pushups',
        title: '200 pompes',
        category: 'sport',
        scope: 'individual',
        type: 'counter',
        target_value: 200,
        unit: 'pompes',
        quick_steps: [10, 25],
        points: 100,
        interval_minutes: null,
        sort_order: 0,
        created_at: start,
      },
      {
        id: 'c-gainage',
        session_id: 's-share',
        exercise_id: 'plank',
        title: '5 min gainage',
        category: 'sport',
        scope: 'individual',
        type: 'timer',
        target_value: 300,
        unit: 'min',
        quick_steps: [60],
        points: 100,
        interval_minutes: null,
        sort_order: 1,
        created_at: start,
      },
      {
        id: 'c-photo',
        session_id: 's-share',
        exercise_id: null,
        title: '1 photo / heure',
        category: 'fun',
        scope: 'collective',
        type: 'photo_periodic',
        target_value: 8,
        unit: 'photos',
        quick_steps: [1],
        points: 100,
        interval_minutes: 60,
        sort_order: 2,
        created_at: start,
      },
    ],
    logs: [
      // Emma en tête : 300 pompes + 300s gainage
      {
        id: 'l-emma-1',
        session_id: 's-share',
        challenge_id: 'c-pompes',
        user_id: 'u2',
        delta_value: 300,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-10-18T10:15:00Z',
        deleted_at: null,
      },
      {
        id: 'l-emma-2',
        session_id: 's-share',
        challenge_id: 'c-gainage',
        user_id: 'u2',
        delta_value: 300,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-10-18T11:00:00Z',
        deleted_at: null,
      },
      // Alex 2e : 200 pompes + 150s gainage
      {
        id: 'l-alex-1',
        session_id: 's-share',
        challenge_id: 'c-pompes',
        user_id: 'u1',
        delta_value: 200,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-10-18T10:00:00Z',
        deleted_at: null,
      },
      {
        id: 'l-alex-2',
        session_id: 's-share',
        challenge_id: 'c-gainage',
        user_id: 'u1',
        delta_value: 150,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-10-18T12:00:00Z',
        deleted_at: null,
      },
      // Lucas 3e : 120 pompes
      {
        id: 'l-lucas-1',
        session_id: 's-share',
        challenge_id: 'c-pompes',
        user_id: 'u3',
        delta_value: 120,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-10-18T10:30:00Z',
        deleted_at: null,
      },
      // Hugo 4e : 40 pompes (hors podium) + un énorme log supprimé qui doit être ignoré !
      {
        id: 'l-hugo-1',
        session_id: 's-share',
        challenge_id: 'c-pompes',
        user_id: 'u4',
        delta_value: 40,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-10-18T10:45:00Z',
        deleted_at: null,
      },
      {
        id: 'l-hugo-deleted',
        session_id: 's-share',
        challenge_id: 'c-pompes',
        user_id: 'u4',
        delta_value: 9999,
        slot_index: null,
        note: 'Erreur annulée',
        photo_path: 'data:image/png;base64,deleted',
        photo_url: 'https://example.com/deleted.webp',
        created_at: '2026-10-18T10:46:00Z',
        deleted_at: '2026-10-18T10:47:00Z',
      },
      // 7 photos actives dans le désordre + 1 photo soft-deleted
      {
        id: 'ph-5',
        session_id: 's-share',
        challenge_id: 'c-photo',
        user_id: 'u1',
        delta_value: 1,
        slot_index: 5,
        note: 'Mi-parcours !',
        photo_path: 's/ph5.webp',
        photo_url: 'https://cdn.example.com/ph5.webp',
        created_at: '2026-10-18T13:10:00Z',
        deleted_at: null,
      },
      {
        id: 'ph-1',
        session_id: 's-share',
        challenge_id: 'c-photo',
        user_id: 'u2',
        delta_value: 1,
        slot_index: 1,
        note: 'Top départ',
        photo_path: 'data:image/svg+xml;utf8,<svg/>',
        created_at: '2026-10-18T09:10:00Z',
        deleted_at: null,
      },
      {
        id: 'ph-2-deleted',
        session_id: 's-share',
        challenge_id: 'c-photo',
        user_id: 'u2',
        delta_value: 1,
        slot_index: 2,
        note: 'Photo supprimée',
        photo_path: 'data:image/svg+xml;utf8,<svg/>',
        created_at: '2026-10-18T10:10:00Z',
        deleted_at: '2026-10-18T10:12:00Z',
      },
      {
        id: 'ph-3',
        session_id: 's-share',
        challenge_id: 'c-photo',
        user_id: 'u3',
        delta_value: 1,
        slot_index: 3,
        note: null,
        photo_path: 's/ph3.webp',
        created_at: '2026-10-18T11:10:00Z',
        deleted_at: null,
      },
      {
        id: 'ph-4',
        session_id: 's-share',
        challenge_id: 'c-photo',
        user_id: 'u1',
        delta_value: 1,
        slot_index: 4,
        note: 'Pause café',
        photo_path: 's/ph4.webp',
        created_at: '2026-10-18T12:10:00Z',
        deleted_at: null,
      },
      {
        id: 'ph-6',
        session_id: 's-share',
        challenge_id: 'c-photo',
        user_id: 'u2',
        delta_value: 1,
        slot_index: 6,
        note: 'Sprint',
        photo_path: 's/ph6.webp',
        created_at: '2026-10-18T14:10:00Z',
        deleted_at: null,
      },
      {
        id: 'ph-7',
        session_id: 's-share',
        challenge_id: 'c-photo',
        user_id: 'u4',
        delta_value: 1,
        slot_index: 7,
        note: 'Coup de boost',
        photo_path: 's/ph7.webp',
        created_at: '2026-10-18T15:10:00Z',
        deleted_at: null,
      },
      {
        id: 'ph-8',
        session_id: 's-share',
        challenge_id: 'c-photo',
        user_id: 'u1',
        delta_value: 1,
        slot_index: 8,
        note: 'Photo au-delà de la limite 6',
        photo_path: 's/ph8.webp',
        created_at: '2026-10-18T16:10:00Z',
        deleted_at: null,
      },
    ],
  };

  return { ...base, ...overrides };
}

describe('shareCard helpers', () => {
  it('slugifies French session titles cleanly for PNG filenames', () => {
    expect(slugifySessionTitle('Marathon Automne — 10h !')).toBe('marathon-automne-10h');
    expect(slugifySessionTitle('Édition Été : Défis & Sport 100%')).toBe(
      'edition-ete-defis-sport-100',
    );
    expect(slugifySessionTitle('   !!!   ')).toBe('session');
    expect(buildShareCardFileName('Soirée Noël 2026')).toBe('rushdefis-bilan-soiree-noel-2026.png');
  });

  it('maps session modes to French labels', () => {
    expect(getSessionModeLabel('coop')).toBe('Coopératif');
    expect(getSessionModeLabel('competitive_solo')).toBe('Compétitif Solo');
    expect(getSessionModeLabel('competitive_teams')).toBe('Compétitif Équipes');
  });

  it('builds share card data while ignoring soft-deleted logs, sorting podium, and capping badges/photos', () => {
    const bundle = makeShareBundle();
    const data = buildShareCardData(bundle);

    expect(data.title).toBe('Marathon Automne — 10h !');
    expect(data.modeLabel).toBe('Coopératif');
    expect(data.statusLabel).toBe('Terminée');
    expect(data.durationLabel).toBe('10h');
    expect(data.participantsCount).toBe(4);
    expect(data.fileName).toBe('rushdefis-bilan-marathon-automne-10h.png');

    // Podium strictly capped at top 3 & ignores Hugo's deleted 9999-rep log
    expect(data.podium).toHaveLength(MAX_SHARE_CARD_PODIUM);
    expect(data.podium.map((p) => p.displayName)).toEqual(['Emma', 'Alex', 'Lucas']);
    expect(data.podium.map((p) => p.rank)).toEqual([1, 2, 3]);
    expect(data.podium[0].points).toBeGreaterThan(data.podium[1].points);
    expect(data.podium[1].points).toBeGreaterThan(data.podium[2].points);

    // Badges capped at 4 even though 5 badges exist (MVP, reps, timer, photo, best-set)
    expect(data.badges).toHaveLength(MAX_SHARE_CARD_BADGES);

    // Photos capped at 6, ignores deleted photos (l-hugo-deleted, ph-2-deleted), sorted by slot_index
    expect(data.photos).toHaveLength(MAX_SHARE_CARD_PHOTOS);
    expect(data.photos.map((p) => p.id)).toEqual(['ph-1', 'ph-3', 'ph-4', 'ph-5', 'ph-6', 'ph-7']);
    expect(data.photos.map((p) => p.slotLabel)).toEqual(['H1', 'H3', 'H4', 'H5', 'H6', 'H7']);
    // Prefers resolved photo_url over photo_path when available
    expect(data.photos.find((p) => p.id === 'ph-5')?.url).toBe('https://cdn.example.com/ph5.webp');
    // Fallback caption when note is null
    expect(data.photos.find((p) => p.id === 'ph-3')?.caption).toBe('Souvenir H3');
    expect(data.photos.find((p) => p.id === 'ph-1')?.authorName).toBe('Emma');
  });

  it('handles sessions with zero photos and computes slot labels for unslotted photos', () => {
    const emptyBundle = makeShareBundle({ logs: [] });
    const emptyData = buildShareCardData(emptyBundle);

    expect(emptyData.photos).toEqual([]);
    expect(emptyData.badges).toEqual([]);
    expect(emptyData.totalActionsCount).toBe(0);
    expect(emptyData.challengeHighlights).toHaveLength(3);

    const unslottedBundle = makeShareBundle({
      logs: [
        {
          id: 'ph-unslotted',
          session_id: 's-share',
          challenge_id: 'c-photo',
          user_id: 'u1',
          delta_value: 1,
          slot_index: null,
          note: 'Bonus hors créneau',
          photo_path: 'data:image/png;base64,abc',
          created_at: '2026-10-18T11:30:00Z', // 2h30 after 09:00 -> H3
          deleted_at: null,
        },
      ],
    });
    const unslottedData = buildShareCardData(unslottedBundle);
    expect(unslottedData.photos).toHaveLength(1);
    expect(unslottedData.photos[0].slotLabel).toBe('H3');
    expect(unslottedData.photos[0].caption).toBe('Bonus hors créneau');
  });
});
