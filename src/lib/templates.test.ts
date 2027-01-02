import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDuplicateSessionInput,
  challengeToDraft,
  resolveQuickStartTab,
  sessionBundleToDraft,
  sortUserTemplates,
} from './templates';
import { dataService } from '../services/dataService';
import { resetDemoDb } from '../services/demoStore';
import type { Challenge, SessionBundle } from '../types';

function makeChallenge(overrides: Partial<Challenge> = {}): Challenge {
  return {
    id: 'ch-1',
    session_id: 's-1',
    exercise_id: 'pushups',
    title: '400 pompes',
    category: 'sport',
    scope: 'individual',
    type: 'counter',
    target_value: 400,
    unit: 'pompes',
    quick_steps: [10, 20, 50],
    points: 120,
    interval_minutes: null,
    sort_order: 0,
    created_at: '2026-12-20T10:00:00Z',
    ...overrides,
  };
}

function makeSourceBundle(overrides?: Partial<SessionBundle>): SessionBundle {
  const created = '2026-12-20T10:00:00Z';
  return {
    session: {
      id: 's-1',
      host_id: 'u-me',
      title: 'Clash Équipes 6h30',
      description: 'Team Alpha vs Team Oméga',
      mode: 'competitive_teams',
      status: 'completed',
      duration_seconds: 6 * 3600 + 30 * 60,
      started_at: created,
      paused_at: null,
      ended_at: '2026-12-20T16:30:00Z',
      elapsed_seconds_before_pause: 0,
      invite_code: 'RUSH-CLSH',
      is_template: true,
      created_at: created,
    },
    participants: [
      {
        id: 'p-1',
        session_id: 's-1',
        user_id: 'u-me',
        team_name: 'Team Alpha',
        role: 'host',
        joined_at: created,
      },
      {
        id: 'p-2',
        session_id: 's-1',
        user_id: 'u-lucas',
        team_name: 'Team Oméga',
        role: 'member',
        joined_at: created,
      },
      {
        id: 'p-3',
        session_id: 's-1',
        user_id: 'u-stranger',
        team_name: 'Team Oméga',
        role: 'member',
        joined_at: created,
      },
    ],
    challenges: [
      makeChallenge({ id: 'ch-2', title: 'Deuxième', sort_order: 2 }),
      makeChallenge({ id: 'ch-1', title: 'Premier', sort_order: 0 }),
    ],
    logs: [],
    ...overrides,
  };
}

describe('templates helpers', () => {
  it('converts a challenge into an independent draft without mutating quick_steps', () => {
    const original = makeChallenge();
    const draft = challengeToDraft(original);

    expect(draft).toEqual({
      exercise_id: 'pushups',
      title: '400 pompes',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 400,
      unit: 'pompes',
      quick_steps: [10, 20, 50],
      points: 120,
      interval_minutes: null,
    });
    expect('id' in draft).toBe(false);

    draft.quick_steps.push(100);
    expect(original.quick_steps).toEqual([10, 20, 50]);
  });

  it('maps a SessionBundle into a pre-filled form draft, sorting challenges and filtering accepted friends', () => {
    const bundle = makeSourceBundle();
    const acceptedFriends = new Set(['u-lucas']);

    const draft = sessionBundleToDraft(bundle, 'u-me', acceptedFriends);

    expect(draft.title).toBe('Clash Équipes 6h30');
    expect(draft.description).toBe('Team Alpha vs Team Oméga');
    expect(draft.mode).toBe('competitive_teams');
    expect(draft.hours).toBe(6);
    expect(draft.minutes).toBe(30);
    expect(draft.invitedFriendIds).toEqual(['u-lucas']);
    expect(draft.teamAssignments).toEqual({
      'u-me': 'Team Alpha',
      'u-lucas': 'Team Oméga',
    });
    expect(draft.challenges.map((c) => c.title)).toEqual(['Premier', 'Deuxième']);
  });

  it('clears team assignments when source session mode is coop and clamps tiny durations to 1 min', () => {
    const coopBundle = makeSourceBundle({
      session: {
        ...makeSourceBundle().session,
        mode: 'coop',
        description: null,
        duration_seconds: 15,
      },
    });

    const draft = sessionBundleToDraft(coopBundle, 'u-me');
    expect(draft.description).toBe('');
    expect(draft.hours).toBe(0);
    expect(draft.minutes).toBe(1);
    expect(draft.teamAssignments).toEqual({});
    expect(draft.invitedFriendIds).toEqual(['u-lucas', 'u-stranger']);
  });

  it('builds a clean duplicate session input with or without participants', () => {
    const bundle = makeSourceBundle();

    const soloDup = buildDuplicateSessionInput(bundle, 'u-me');
    expect(soloDup.title).toBe('Clash Équipes 6h30');
    expect(soloDup.invited_friend_ids).toEqual([]);
    expect(soloDup.team_assignments).toEqual({ 'u-me': 'Team Alpha' });
    expect(soloDup.is_template).toBe(false);
    expect(soloDup.challenges.map((c) => c.title)).toEqual(['Premier', 'Deuxième']);

    const fullDup = buildDuplicateSessionInput(bundle, 'u-me', {
      title: '  Revanche Clash  ',
      includeParticipants: true,
      isTemplate: true,
    });
    expect(fullDup.title).toBe('Revanche Clash');
    expect(fullDup.invited_friend_ids).toEqual(['u-lucas', 'u-stranger']);
    expect(fullDup.team_assignments).toEqual({
      'u-me': 'Team Alpha',
      'u-lucas': 'Team Oméga',
      'u-stranger': 'Team Oméga',
    });
    expect(fullDup.is_template).toBe(true);
  });

  it('filters and sorts user templates by created_at descending', () => {
    const older = makeSourceBundle({
      session: {
        ...makeSourceBundle().session,
        id: 'old',
        created_at: '2026-12-01T10:00:00Z',
        is_template: true,
      },
    });
    const newer = makeSourceBundle({
      session: {
        ...makeSourceBundle().session,
        id: 'new',
        created_at: '2026-12-25T10:00:00Z',
        is_template: true,
      },
    });
    const notTemplate = makeSourceBundle({
      session: {
        ...makeSourceBundle().session,
        id: 'plain',
        created_at: '2026-12-28T10:00:00Z',
        is_template: false,
      },
    });
    const otherHost = makeSourceBundle({
      session: {
        ...makeSourceBundle().session,
        id: 'other',
        host_id: 'u-lucas',
        created_at: '2026-12-29T10:00:00Z',
        is_template: true,
      },
    });

    const result = sortUserTemplates([older, notTemplate, otherHost, newer], 'u-me');
    expect(result.map((b) => b.session.id)).toEqual(['new', 'old']);
  });
});

describe('dataService templates & duplication (Demo Mode)', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    });
    vi.stubGlobal('window', {
      dispatchEvent: vi.fn(),
    });
    vi.stubGlobal(
      'CustomEvent',
      class {
        type: string;
        constructor(type: string) {
          this.type = type;
        }
      },
    );
    resetDemoDb();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists seeded templates, toggles template status, and creates a session saved as template', async () => {
    const initial = await dataService.listMyTemplates('demo-user-me');
    expect(initial.map((t) => t.session.id)).toEqual(['demo-session-past-1']);

    await dataService.setSessionTemplate('demo-session-past-1', false);
    const afterRemove = await dataService.listMyTemplates('demo-user-me');
    expect(afterRemove).toEqual([]);

    const created = await dataService.createSession('demo-user-me', {
      title: 'Mon Modèle Perso',
      description: 'Test modèle',
      mode: 'coop',
      duration_seconds: 3 * 3600,
      invited_friend_ids: ['demo-user-lucas'],
      challenges: [challengeToDraft(makeChallenge())],
      is_template: true,
    });
    expect(created.is_template).toBe(true);

    const afterCreate = await dataService.listMyTemplates('demo-user-me');
    expect(afterCreate).toHaveLength(1);
    expect(afterCreate[0].session.id).toBe(created.id);
    expect(afterCreate[0].challenges).toHaveLength(1);
  });

  it('duplicates a session into a fresh waiting session with a new invite code', async () => {
    const source = await dataService.getSessionBundle('demo-session-past-2');
    expect(source).not.toBeNull();

    const duplicated = await dataService.duplicateSession('demo-session-past-2', 'demo-user-me', {
      title: 'Revanche 6h',
      includeParticipants: true,
    });

    expect(duplicated.id).not.toBe('demo-session-past-2');
    expect(duplicated.host_id).toBe('demo-user-me');
    expect(duplicated.status).toBe('waiting');
    expect(duplicated.title).toBe('Revanche 6h');
    expect(duplicated.mode).toBe(source!.session.mode);
    expect(duplicated.duration_seconds).toBe(source!.session.duration_seconds);
    expect(duplicated.invite_code).not.toBe(source!.session.invite_code);

    const dupBundle = await dataService.getSessionBundle(duplicated.id);
    expect(dupBundle?.challenges.map((c) => c.title)).toEqual(
      source!.challenges.map((c) => c.title),
    );
    expect(dupBundle?.participants.map((p) => p.user_id).sort()).toEqual(
      source!.participants.map((p) => p.user_id).sort(),
    );
    expect(dupBundle?.logs).toEqual([]);
  });
});

describe('resolveQuickStartTab', () => {
  it('defaults to presets when user has no favorite templates', () => {
    expect(resolveQuickStartTab(0, null)).toBe('presets');
  });

  it('defaults to templates when user has at least one favorite template', () => {
    expect(resolveQuickStartTab(1, null)).toBe('templates');
    expect(resolveQuickStartTab(4, null)).toBe('templates');
  });

  it('honors manual tab selection regardless of favorites count', () => {
    expect(resolveQuickStartTab(3, 'presets')).toBe('presets');
    expect(resolveQuickStartTab(0, 'templates')).toBe('templates');
  });
});
