import { describe, expect, it } from 'vitest';
import type { Challenge, ProgressLog, Session, SessionBundle, SessionParticipant } from '../../types';
import {
  computeSessionBadges,
  computeSessionGlobalPace,
  computeStandings,
  computeVictorySummary,
  formatRaceDelta,
  formatRaceTime,
  getSessionElapsedSeconds,
  getSessionRemainingSeconds,
  hasSessionTimeLimit,
  isSessionFullyCompleted,
  isTimeRaceSession,
} from '../stats';

function makeRaceSession(overrides?: Partial<Session>): Session {
  return {
    id: 'race-1',
    host_id: 'u1',
    title: 'Sprint 100 pompes',
    description: null,
    mode: 'competitive_solo',
    ranking_rule: 'time',
    status: 'active',
    duration_seconds: 0,
    started_at: '2027-01-02T10:00:00.000Z',
    paused_at: null,
    ended_at: null,
    elapsed_seconds_before_pause: 0,
    invite_code: 'RACE12',
    is_template: false,
    created_at: '2027-01-02T09:55:00.000Z',
    ...overrides,
  };
}

function makeParticipant(id: string, name: string, role: 'host' | 'member' = 'member'): SessionParticipant {
  return {
    id: `p-${id}`,
    session_id: 'race-1',
    user_id: id,
    team_name: null,
    role,
    joined_at: '2027-01-02T09:55:00.000Z',
    profile: {
      id,
      display_name: name,
      avatar_url: null,
      friend_code: `${name.toUpperCase()}#1000`,
      created_at: '2027-01-01T00:00:00.000Z',
    },
  };
}

function makeChallenge(overrides?: Partial<Challenge>): Challenge {
  return {
    id: 'ch-pushups',
    session_id: 'race-1',
    exercise_id: 'pushups',
    title: '100 pompes',
    category: 'sport',
    scope: 'individual',
    type: 'counter',
    target_value: 100,
    unit: 'pompes',
    quick_steps: [10, 20, 25],
    points: 0,
    interval_minutes: null,
    sort_order: 0,
    created_at: '2027-01-02T09:55:00.000Z',
    ...overrides,
  };
}

function makeLog(overrides: Partial<ProgressLog> & Pick<ProgressLog, 'id' | 'user_id' | 'delta_value'>): ProgressLog {
  return {
    session_id: 'race-1',
    challenge_id: 'ch-pushups',
    slot_index: null,
    note: null,
    photo_path: null,
    photo_url: null,
    session_elapsed_seconds: null,
    created_at: '2027-01-02T10:01:00.000Z',
    deleted_at: null,
    ...overrides,
  };
}

describe('Solo time-race stats engine', () => {
  it('identifies time-race sessions and uncapped clocks accurately', () => {
    const uncapped = makeRaceSession({ duration_seconds: 0 });
    const capped = makeRaceSession({ duration_seconds: 900 });
    const pointsSolo = makeRaceSession({ ranking_rule: 'points', duration_seconds: 3600 });

    expect(isTimeRaceSession(uncapped)).toBe(true);
    expect(isTimeRaceSession(capped)).toBe(true);
    expect(isTimeRaceSession(pointsSolo)).toBe(false);
    expect(hasSessionTimeLimit(uncapped)).toBe(false);
    expect(hasSessionTimeLimit(capped)).toBe(true);

    const nowMs = new Date('2027-01-02T10:12:30.000Z').getTime();
    expect(getSessionElapsedSeconds(uncapped, nowMs)).toBe(750);
    expect(getSessionRemainingSeconds(uncapped, nowMs)).toBe(0);
    expect(getSessionElapsedSeconds(capped, nowMs)).toBe(750);
    expect(getSessionRemainingSeconds(capped, nowMs)).toBe(150);

    const pace = computeSessionGlobalPace(uncapped, 45, nowMs);
    expect(pace.status).toBe('on_track');
    expect(pace.label).toBe('Course en cours');
  });

  it('ranks finishers by fastest finishElapsedSeconds then runners by completionPct', () => {
    const session = makeRaceSession();
    const bundle: SessionBundle = {
      session,
      participants: [
        makeParticipant('u1', 'Alex', 'host'),
        makeParticipant('u2', 'Lucas'),
        makeParticipant('u3', 'Chloé'),
        makeParticipant('u4', 'Sam'),
      ],
      challenges: [makeChallenge()],
      logs: [
        // Lucas finishes in 228s (03:48) + adds bonus reps at 260s -> stays frozen at 228s
        makeLog({ id: 'l1', user_id: 'u2', delta_value: 60, session_elapsed_seconds: 120, created_at: '2027-01-02T10:02:00.000Z' }),
        makeLog({ id: 'l2', user_id: 'u2', delta_value: 40, session_elapsed_seconds: 228, created_at: '2027-01-02T10:03:48.000Z' }),
        makeLog({ id: 'l3', user_id: 'u2', delta_value: 10, session_elapsed_seconds: 260, created_at: '2027-01-02T10:04:20.000Z' }),
        // Alex finishes in 252s (04:12)
        makeLog({ id: 'l4', user_id: 'u1', delta_value: 100, session_elapsed_seconds: 252, created_at: '2027-01-02T10:04:12.000Z' }),
        // Chloé is at 80%
        makeLog({ id: 'l5', user_id: 'u3', delta_value: 80, session_elapsed_seconds: 240, created_at: '2027-01-02T10:04:00.000Z' }),
        // Sam is at 40%
        makeLog({ id: 'l6', user_id: 'u4', delta_value: 40, session_elapsed_seconds: 230, created_at: '2027-01-02T10:03:50.000Z' }),
      ],
    };

    const standings = computeStandings(bundle);
    expect(standings.participants.map((p) => p.userId)).toEqual(['u2', 'u1', 'u3', 'u4']);
    expect(standings.participants[0].finishElapsedSeconds).toBe(228);
    expect(standings.participants[1].finishElapsedSeconds).toBe(252);
    expect(standings.participants[2].finishElapsedSeconds).toBeNull();
    expect(standings.participants[2].completionPct).toBe(80);
    expect(standings.participants[3].finishElapsedSeconds).toBeNull();
    expect(isSessionFullyCompleted(bundle)).toBe(false);

    const badges = computeSessionBadges(bundle);
    expect(badges[0]).toMatchObject({
      id: 'mvp',
      title: 'Vainqueur du chrono',
      userId: 'u2',
      metricLabel: '03:48',
    });
  });

  it('reopens a participant race when their finishing log is soft-deleted (Undo)', () => {
    const session = makeRaceSession();
    const bundle: SessionBundle = {
      session,
      participants: [makeParticipant('u1', 'Alex', 'host'), makeParticipant('u2', 'Lucas')],
      challenges: [makeChallenge()],
      logs: [
        makeLog({ id: 'l1', user_id: 'u1', delta_value: 60, session_elapsed_seconds: 90, created_at: '2027-01-02T10:01:30.000Z' }),
        makeLog({
          id: 'l2',
          user_id: 'u1',
          delta_value: 40,
          session_elapsed_seconds: 150,
          created_at: '2027-01-02T10:02:30.000Z',
          deleted_at: '2027-01-02T10:02:35.000Z',
        }),
        makeLog({ id: 'l3', user_id: 'u2', delta_value: 100, session_elapsed_seconds: 210, created_at: '2027-01-02T10:03:30.000Z' }),
      ],
    };

    const standings = computeStandings(bundle);
    expect(standings.participants[0].userId).toBe('u2');
    expect(standings.participants[0].finishElapsedSeconds).toBe(210);
    expect(standings.participants[1].userId).toBe('u1');
    expect(standings.participants[1].finishElapsedSeconds).toBeNull();
    expect(standings.participants[1].completionPct).toBe(60);
  });

  it('computes victory summary with finish times and handles tie-breaking by created_at', () => {
    const session = makeRaceSession({ status: 'completed', ended_at: '2027-01-02T10:05:00.000Z', elapsed_seconds_before_pause: 300, started_at: null });
    const bundle: SessionBundle = {
      session,
      participants: [makeParticipant('u1', 'Alex', 'host'), makeParticipant('u2', 'Lucas')],
      challenges: [makeChallenge()],
      logs: [
        makeLog({ id: 'l1', user_id: 'u2', delta_value: 100, session_elapsed_seconds: 180, created_at: '2027-01-02T10:03:00.200Z' }),
        makeLog({ id: 'l2', user_id: 'u1', delta_value: 100, session_elapsed_seconds: 180, created_at: '2027-01-02T10:03:00.900Z' }),
      ],
    };

    expect(isSessionFullyCompleted(bundle)).toBe(true);
    const victory = computeVictorySummary(bundle);
    expect(victory.savedSeconds).toBe(0);
    expect(victory.podium[0]).toMatchObject({ id: 'u2', finishElapsedSeconds: 180 });
    expect(victory.podium[1]).toMatchObject({ id: 'u1', finishElapsedSeconds: 180 });
  });

  it('formats race times and deltas cleanly', () => {
    expect(formatRaceTime(45)).toBe('00:45');
    expect(formatRaceTime(228)).toBe('03:48');
    expect(formatRaceTime(3845)).toBe('1:04:05');
    expect(formatRaceDelta(0)).toBe('Ex æquo');
    expect(formatRaceDelta(24)).toBe('+24s');
    expect(formatRaceDelta(65)).toBe('+1m 05s');
    expect(formatRaceDelta(3720)).toBe('+1h 02m');
  });
});
