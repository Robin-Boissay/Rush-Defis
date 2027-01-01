import { describe, expect, it } from 'vitest';
import type { SessionBundle, SessionSummary } from '../types';
import {
  buildCsvFilename,
  buildSessionLogsCsv,
  buildSessionTextRecap,
  filterAndSortHistory,
  filterAndSortSessionSummaries,
} from './recapExport';

function makeBundle(overrides?: Partial<SessionBundle['session']>): SessionBundle {
  const start = '2026-12-28T10:00:00Z';
  const end = '2026-12-28T16:00:00Z';
  return {
    session: {
      id: overrides?.id || 's1',
      host_id: 'u1',
      title: overrides?.title || 'Marathon Hiver, Édition "Pro"',
      description: 'Soirée gaming & sport',
      mode: overrides?.mode || 'coop',
      status: 'completed',
      duration_seconds: 6 * 3600,
      started_at: overrides?.started_at || start,
      paused_at: null,
      ended_at: end,
      elapsed_seconds_before_pause: 0,
      invite_code: 'RUSH-WINT',
      is_template: overrides?.is_template ?? false,
      created_at: overrides?.created_at || start,
    },
    participants: [
      {
        id: 'p1',
        session_id: overrides?.id || 's1',
        user_id: 'u1',
        team_name: null,
        role: 'host',
        joined_at: start,
        profile: { id: 'u1', display_name: 'Alex', avatar_url: null, friend_code: 'ALEX#1', created_at: start },
      },
      {
        id: 'p2',
        session_id: overrides?.id || 's1',
        user_id: 'u2',
        team_name: null,
        role: 'member',
        joined_at: start,
        profile: { id: 'u2', display_name: 'Lucas', avatar_url: null, friend_code: 'LUCA#2', created_at: start },
      },
    ],
    challenges: [
      {
        id: 'c1',
        session_id: overrides?.id || 's1',
        exercise_id: 'pushups',
        title: '200 pompes',
        category: 'sport',
        scope: 'individual',
        type: 'counter',
        target_value: 200,
        unit: 'pompes',
        quick_steps: [10, 20],
        points: 100,
        interval_minutes: null,
        sort_order: 0,
        created_at: start,
      },
    ],
    logs: [
      {
        id: 'l1',
        session_id: overrides?.id || 's1',
        challenge_id: 'c1',
        user_id: 'u1',
        delta_value: 250,
        slot_index: null,
        note: 'Super "série", à fond',
        photo_path: null,
        created_at: '2026-12-28T11:00:00Z',
        deleted_at: null,
      },
      {
        id: 'l2-deleted',
        session_id: overrides?.id || 's1',
        challenge_id: 'c1',
        user_id: 'u2',
        delta_value: 500,
        slot_index: null,
        note: 'Annulé',
        photo_path: null,
        created_at: '2026-12-28T11:05:00Z',
        deleted_at: '2026-12-28T11:06:00Z',
      },
    ],
  };
}

describe('recapExport & history filter/sort', () => {
  it('generates a clean formatted text recap ignoring soft-deleted logs', () => {
    const bundle = makeBundle();
    const text = buildSessionTextRecap(bundle);

    expect(text).toContain('Marathon Hiver, Édition "Pro"');
    expect(text).toContain('Alex');
    expect(text).toContain('200 pompes');
    expect(text).not.toContain('500');
  });

  it('generates UTF-8 BOM CSV with proper RFC-4180 escaping and ignores soft-deleted logs', () => {
    const bundle = makeBundle();
    const csv = buildSessionLogsCsv(bundle);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2); // header + 1 active log
    expect(lines[1]).toContain('"Super ""série"", à fond"');
    expect(csv).not.toContain('Annulé');
    expect(buildCsvFilename('Marathon 10h — Édition Été!')).toBe(
      'rushdefis-marathon-10h-edition-ete-journal.csv',
    );
  });

  it('filters and sorts history bundles by query, mode, templates and completion', () => {
    const olderLow = makeBundle({
      id: 's-old',
      title: 'Session Automne',
      started_at: '2026-10-01T10:00:00Z',
      is_template: true,
    });
    const newerHigh = makeBundle({
      id: 's-new',
      title: 'Sprint Noël',
      started_at: '2026-12-25T10:00:00Z',
      mode: 'competitive_solo',
    });
    newerHigh.logs.push({
      id: 'l-boost',
      session_id: 's-new',
      challenge_id: 'c1',
      user_id: 'u2',
      delta_value: 200,
      slot_index: null,
      note: null,
      photo_path: null,
      created_at: '2026-12-25T12:00:00Z',
      deleted_at: null,
    });

    const byCompletion = filterAndSortHistory([olderLow, newerHigh], {
      searchQuery: '',
      modeFilter: 'all',
      friendFilter: 'all',
      templatesOnly: false,
      sortBy: 'completion_desc',
    });
    expect(byCompletion.map((b) => b.session.id)).toEqual(['s-new', 's-old']);

    const searchByChallenge = filterAndSortHistory([olderLow, newerHigh], {
      searchQuery: 'noël',
      modeFilter: 'all',
      friendFilter: 'all',
      templatesOnly: false,
      sortBy: 'newest',
    });
    expect(searchByChallenge.map((b) => b.session.id)).toEqual(['s-new']);
  });

  it('filters and sorts session summaries by search, mode, friend, templates and sort keys', () => {
    const makeSummary = (
      id: string,
      opts: {
        title: string;
        startedAt: string;
        mode?: SessionSummary['session']['mode'];
        isTemplate?: boolean;
        elapsedSeconds?: number;
        completionPct?: number;
        photoCount?: number;
        challengeTitles?: string[];
        participantIds?: string[];
        mvpName?: string | null;
      },
    ): SessionSummary => {
      const base = makeBundle({
        id,
        title: opts.title,
        started_at: opts.startedAt,
        created_at: opts.startedAt,
        mode: opts.mode || 'coop',
        is_template: opts.isTemplate ?? false,
      });
      if (opts.elapsedSeconds !== undefined) {
        base.session.started_at = null;
        base.session.elapsed_seconds_before_pause = opts.elapsedSeconds;
      }
      const participants = opts.participantIds
        ? base.participants.filter((p) => opts.participantIds!.includes(p.user_id))
        : base.participants;
      return {
        session: base.session,
        participants,
        overallCompletionPct: opts.completionPct ?? 50,
        completedChallengesCount: 1,
        totalChallengeInstances: 2,
        challengesCount: (opts.challengeTitles ?? ['200 pompes']).length,
        challengeTitles: opts.challengeTitles ?? ['200 pompes'],
        photoCount: opts.photoCount ?? 0,
        activePhotoChallenges: [],
        filledPhotoSlotsByChallenge: {},
        mvpName: opts.mvpName ?? 'Alex',
      };
    };

    const s1 = makeSummary('sum-1', {
      title: 'Session Automne',
      startedAt: '2026-10-01T10:00:00Z',
      mode: 'coop',
      isTemplate: true,
      elapsedSeconds: 7200,
      completionPct: 60,
      photoCount: 5,
      challengeTitles: ['100 tractions'],
      participantIds: ['u1'],
    });
    const s2 = makeSummary('sum-2', {
      title: 'Sprint Noël',
      startedAt: '2026-12-25T10:00:00Z',
      mode: 'competitive_solo',
      isTemplate: false,
      elapsedSeconds: 3600,
      completionPct: 95,
      photoCount: 2,
      challengeTitles: ['200 pompes'],
      participantIds: ['u1', 'u2'],
    });
    const s3 = makeSummary('sum-3', {
      title: 'Nuit Gaming',
      startedAt: '2026-11-15T20:00:00Z',
      mode: 'competitive_teams',
      isTemplate: true,
      elapsedSeconds: 14400,
      completionPct: 80,
      photoCount: 8,
      challengeTitles: ['5 Top 1 Fortnite'],
      participantIds: ['u1', 'u2'],
    });

    const list = [s1, s2, s3];

    expect(
      filterAndSortSessionSummaries(list, {
        searchQuery: '',
        modeFilter: 'all',
        friendFilter: 'all',
        templatesOnly: false,
        sortBy: 'newest',
      }).map((s) => s.session.id),
    ).toEqual(['sum-2', 'sum-3', 'sum-1']);

    expect(
      filterAndSortSessionSummaries(list, {
        searchQuery: '',
        modeFilter: 'all',
        friendFilter: 'all',
        templatesOnly: false,
        sortBy: 'oldest',
      }).map((s) => s.session.id),
    ).toEqual(['sum-1', 'sum-3', 'sum-2']);

    expect(
      filterAndSortSessionSummaries(list, {
        searchQuery: '',
        modeFilter: 'all',
        friendFilter: 'all',
        templatesOnly: false,
        sortBy: 'completion_desc',
      }).map((s) => s.session.id),
    ).toEqual(['sum-2', 'sum-3', 'sum-1']);

    expect(
      filterAndSortSessionSummaries(list, {
        searchQuery: '',
        modeFilter: 'all',
        friendFilter: 'all',
        templatesOnly: false,
        sortBy: 'duration_desc',
      }).map((s) => s.session.id),
    ).toEqual(['sum-3', 'sum-1', 'sum-2']);

    expect(
      filterAndSortSessionSummaries(list, {
        searchQuery: '',
        modeFilter: 'all',
        friendFilter: 'all',
        templatesOnly: false,
        sortBy: 'photos_desc',
      }).map((s) => s.session.id),
    ).toEqual(['sum-3', 'sum-1', 'sum-2']);

    // Search by challenge title
    expect(
      filterAndSortSessionSummaries(list, {
        searchQuery: 'tractions',
        modeFilter: 'all',
        friendFilter: 'all',
        templatesOnly: false,
        sortBy: 'newest',
      }).map((s) => s.session.id),
    ).toEqual(['sum-1']);

    // Search by friend name + templatesOnly + modeFilter
    expect(
      filterAndSortSessionSummaries(list, {
        searchQuery: 'lucas',
        modeFilter: 'competitive_teams',
        friendFilter: 'u2',
        templatesOnly: true,
        sortBy: 'newest',
      }).map((s) => s.session.id),
    ).toEqual(['sum-3']);
  });
});
