import { describe, expect, it } from 'vitest';
import type {
  Challenge,
  LeagueMemberRow,
  Profile,
  ProgressLog,
  Session,
  SessionBundle,
  SessionParticipant,
} from '../types';
import {
  computeActiveWeekStreak,
  computeFriendsLeague,
  getLeaguePeriodLabel,
  sortLeagueMembers,
} from './leagues';

function makeProfile(id: string, displayName: string): Profile {
  return {
    id,
    display_name: displayName,
    avatar_url: null,
    friend_code: `${displayName.toUpperCase()}#1000`,
    created_at: '2026-01-01T10:00:00.000Z',
  };
}

function makeParticipant(sessionId: string, profile: Profile, role: 'host' | 'member' = 'member'): SessionParticipant {
  return {
    id: `sp-${sessionId}-${profile.id}`,
    session_id: sessionId,
    user_id: profile.id,
    team_name: null,
    role,
    joined_at: '2026-12-01T10:00:00.000Z',
    profile,
  };
}

function makeChallenge(overrides: Partial<Challenge> & { id: string; session_id: string }): Challenge {
  return {
    exercise_id: null,
    title: '100 pompes',
    category: 'sport',
    scope: 'individual',
    type: 'counter',
    target_value: 100,
    unit: 'pompes',
    quick_steps: [10, 20],
    points: 100,
    interval_minutes: null,
    sort_order: 0,
    created_at: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeLog(
  overrides: Partial<ProgressLog> & {
    id: string;
    session_id: string;
    challenge_id: string;
    user_id: string;
  },
): ProgressLog {
  return {
    delta_value: 10,
    slot_index: null,
    note: null,
    photo_path: null,
    created_at: '2027-01-02T10:00:00.000Z',
    deleted_at: null,
    ...overrides,
  };
}

function makeSession(overrides: Partial<Session> & { id: string; host_id: string }): Session {
  return {
    title: 'Session Test',
    description: null,
    mode: 'coop',
    status: 'completed',
    duration_seconds: 7200,
    started_at: '2027-01-02T08:00:00.000Z',
    paused_at: null,
    ended_at: '2027-01-02T10:00:00.000Z',
    elapsed_seconds_before_pause: 0,
    invite_code: 'TEST',
    is_template: false,
    created_at: '2027-01-02T07:50:00.000Z',
    ...overrides,
  };
}

describe('getLeaguePeriodLabel', () => {
  it('formate le mois courant en français avec majuscule', () => {
    expect(getLeaguePeriodLabel('month', new Date('2027-01-02T12:00:00.000Z'))).toBe('Janvier 2027');
    expect(getLeaguePeriodLabel('month', new Date('2027-02-14T12:00:00.000Z'))).toBe('Février 2027');
    expect(getLeaguePeriodLabel('month', new Date('2026-08-20T12:00:00.000Z'))).toBe('Août 2026');
    expect(getLeaguePeriodLabel('month', new Date('2026-12-31T23:59:59.000Z'))).toBe('Décembre 2026');
  });

  it('retourne "Tout temps" pour la période all_time', () => {
    expect(getLeaguePeriodLabel('all_time', new Date('2027-01-02T12:00:00.000Z'))).toBe('Tout temps');
  });
});

describe('computeActiveWeekStreak', () => {
  // Samedi 2 janvier 2027 -> semaine ISO courante : lun 28 déc 2026 - dim 3 jan 2027
  const now = new Date('2027-01-02T12:00:00.000Z');

  it('retourne 0 si aucune date valide', () => {
    expect(computeActiveWeekStreak([], now)).toBe(0);
    expect(computeActiveWeekStreak(['invalid-date', ''], now)).toBe(0);
  });

  it('compte 1 semaine et dédoublonne plusieurs sessions dans la même semaine ISO', () => {
    const dates = [
      '2026-12-28T09:00:00.000Z', // lundi de la semaine courante
      '2026-12-31T18:00:00.000Z', // jeudi de la semaine courante
      '2027-01-02T10:00:00.000Z', // samedi de la semaine courante
    ];
    expect(computeActiveWeekStreak(dates, now)).toBe(1);
  });

  it('compte les semaines ISO consécutives à cheval sur un changement d’année', () => {
    const dates = [
      '2027-01-01T10:00:00.000Z', // sem. du 28 déc 2026
      '2026-12-23T14:00:00.000Z', // sem. du 21 déc 2026
      '2026-12-15T19:00:00.000Z', // sem. du 14 déc 2026
      '2026-12-07T08:00:00.000Z', // sem. du 7 déc 2026
    ];
    expect(computeActiveWeekStreak(dates, now)).toBe(4);
  });

  it('inclut la période de grâce si la semaine en cours n’a pas encore de session mais la précédente oui', () => {
    const dates = [
      '2026-12-27T21:00:00.000Z', // dimanche de la semaine précédente (21-27 déc)
      '2026-12-18T11:00:00.000Z', // semaine d'avant (14-20 déc)
    ];
    expect(computeActiveWeekStreak(dates, now)).toBe(2);
  });

  it('casse la série en cas de semaine sautée', () => {
    const dates = [
      '2027-01-02T10:00:00.000Z', // sem. du 28 déc (courante)
      // sem. du 21 déc manquante !
      '2026-12-16T10:00:00.000Z', // sem. du 14 déc
      '2026-12-09T10:00:00.000Z', // sem. du 7 déc
    ];
    expect(computeActiveWeekStreak(dates, now)).toBe(1);
  });

  it('retourne 0 si la dernière session remonte à 2 semaines ou plus', () => {
    const dates = ['2026-12-18T12:00:00.000Z', '2026-12-10T12:00:00.000Z'];
    expect(computeActiveWeekStreak(dates, now)).toBe(0);
  });

  it('respecte strictement la frontière dimanche -> lundi des semaines ISO', () => {
    // Lundi 4 janvier 2027 à 01:00 UTC -> nouvelle semaine ISO (4-10 jan)
    const mondayMorning = new Date('2027-01-04T01:00:00.000Z');
    const dates = [
      '2027-01-03T23:55:00.000Z', // dimanche soir (semaine précédente : 28 déc - 3 jan)
      '2026-12-27T23:55:00.000Z', // dimanche d'avant (semaine : 21 - 27 déc)
    ];
    expect(computeActiveWeekStreak(dates, mondayMorning)).toBe(2);
  });
});

describe('computeFriendsLeague', () => {
  const now = new Date('2027-01-02T15:00:00.000Z');
  const alex = makeProfile('u-alex', 'Alex');
  const lucas = makeProfile('u-lucas', 'Lucas');
  const emma = makeProfile('u-emma', 'Emma');

  // Session 1 : Janvier 2027 (terminée, 2h, Alex + Lucas, Lucas gagne MVP)
  const sJan: SessionBundle = {
    session: makeSession({
      id: 's-jan',
      host_id: alex.id,
      status: 'completed',
      duration_seconds: 7200,
      started_at: '2027-01-02T09:00:00.000Z',
      ended_at: '2027-01-02T11:00:00.000Z',
    }),
    participants: [
      makeParticipant('s-jan', alex, 'host'),
      makeParticipant('s-jan', lucas, 'member'),
    ],
    challenges: [
      makeChallenge({
        id: 'c-jan-pushups',
        session_id: 's-jan',
        exercise_id: 'pushups',
        title: '100 pompes',
        type: 'counter',
        target_value: 100,
        unit: 'pompes',
        points: 100,
      }),
      makeChallenge({
        id: 'c-jan-plank',
        session_id: 's-jan',
        exercise_id: 'plank',
        title: '5 min gainage',
        type: 'timer',
        target_value: 300,
        unit: 'min',
        points: 100,
      }),
    ],
    logs: [
      // Alex : 40 pompes actives + 500 pompes soft-deleted (DOIVENT ÊTRE IGNORÉES) + 120s gainage
      makeLog({
        id: 'l-1',
        session_id: 's-jan',
        challenge_id: 'c-jan-pushups',
        user_id: alex.id,
        delta_value: 40,
      }),
      makeLog({
        id: 'l-2-deleted',
        session_id: 's-jan',
        challenge_id: 'c-jan-pushups',
        user_id: alex.id,
        delta_value: 500,
        deleted_at: '2027-01-02T09:30:00.000Z',
      }),
      makeLog({
        id: 'l-3',
        session_id: 's-jan',
        challenge_id: 'c-jan-plank',
        user_id: alex.id,
        delta_value: 120,
      }),
      // Lucas : 100 pompes (MVP de la session)
      makeLog({
        id: 'l-4',
        session_id: 's-jan',
        challenge_id: 'c-jan-pushups',
        user_id: lucas.id,
        delta_value: 100,
      }),
    ],
  };

  // Session 2 : Décembre 2026 (semaine précédente : 23 déc, terminée 4h, Alex + Emma, Alex MVP)
  const sDec: SessionBundle = {
    session: makeSession({
      id: 's-dec',
      host_id: alex.id,
      status: 'completed',
      duration_seconds: 14400,
      started_at: '2026-12-23T10:00:00.000Z',
      ended_at: '2026-12-23T14:00:00.000Z',
      created_at: '2026-12-23T09:45:00.000Z',
    }),
    participants: [
      makeParticipant('s-dec', alex, 'host'),
      makeParticipant('s-dec', emma, 'member'),
    ],
    challenges: [
      makeChallenge({
        id: 'c-dec-squats',
        session_id: 's-dec',
        exercise_id: 'squats',
        title: '200 squats',
        type: 'counter',
        target_value: 200,
        unit: 'squats',
        points: 150,
      }),
    ],
    logs: [
      makeLog({
        id: 'l-5',
        session_id: 's-dec',
        challenge_id: 'c-dec-squats',
        user_id: alex.id,
        delta_value: 180,
        created_at: '2026-12-23T11:00:00.000Z',
      }),
      makeLog({
        id: 'l-6',
        session_id: 's-dec',
        challenge_id: 'c-dec-squats',
        user_id: emma.id,
        delta_value: 60,
        created_at: '2026-12-23T11:30:00.000Z',
      }),
    ],
  };

  // Session 3 : En attente (started_at = null -> fallback sur created_at en Janvier 2027)
  const sWaitingJan: SessionBundle = {
    session: makeSession({
      id: 's-wait',
      host_id: emma.id,
      status: 'waiting',
      duration_seconds: 3600,
      started_at: null,
      ended_at: null,
      created_at: '2027-01-02T14:00:00.000Z',
    }),
    participants: [makeParticipant('s-wait', emma, 'host')],
    challenges: [],
    logs: [],
  };

  it('filtre correctement la période "month" et ignore les logs soft-deleted', () => {
    const league = computeFriendsLeague({
      viewerUserId: alex.id,
      profiles: [alex, lucas, emma],
      bundles: [sJan, sDec, sWaitingJan],
      period: 'month',
      now,
    });

    expect(league.period).toBe('month');
    expect(league.periodLabel).toBe('Janvier 2027');
    expect(league.generatedAt).toBe(now.toISOString());
    expect(league.members).toHaveLength(3);

    const alexRow = league.members.find((m) => m.profile.id === alex.id)!;
    const lucasRow = league.members.find((m) => m.profile.id === lucas.id)!;
    const emmaRow = league.members.find((m) => m.profile.id === emma.id)!;

    // Alex : 1 session en janvier (2h), 40 pompes (500 supprimées ignorées), 2 actions actives (pompes + gainage), 0 MVP en janvier
    expect(alexRow.isSelf).toBe(true);
    expect(alexRow.totalSessions).toBe(1);
    expect(alexRow.completedSessions).toBe(1);
    expect(alexRow.totalHoursPlayed).toBe(2);
    expect(alexRow.totalReps).toBe(40);
    expect(alexRow.totalActions).toBe(2);
    expect(alexRow.mvpWinsCount).toBe(0);
    expect(alexRow.topExerciseLabel).toBe('Pompes');
    // Série active cross-mois : sem. du 28 déc (2 jan) + sem. du 21 déc (23 déc) = 2
    expect(alexRow.activeWeekStreak).toBe(2);

    // Lucas : 1 session en janvier (2h), 100 pompes, 1 action, 1 MVP
    expect(lucasRow.isSelf).toBe(false);
    expect(lucasRow.totalSessions).toBe(1);
    expect(lucasRow.totalHoursPlayed).toBe(2);
    expect(lucasRow.totalReps).toBe(100);
    expect(lucasRow.totalActions).toBe(1);
    expect(lucasRow.mvpWinsCount).toBe(1);
    expect(lucasRow.topExerciseLabel).toBe('Pompes');
    expect(lucasRow.activeWeekStreak).toBe(1);

    // Emma : 1 session waiting en janvier (0h, fallback sur created_at), 0 reps, série active = 2 (2 jan + 23 déc)
    expect(emmaRow.isSelf).toBe(false);
    expect(emmaRow.totalSessions).toBe(1);
    expect(emmaRow.completedSessions).toBe(0);
    expect(emmaRow.totalHoursPlayed).toBe(0);
    expect(emmaRow.totalReps).toBe(0);
    expect(emmaRow.topExerciseLabel).toBeNull();
    expect(emmaRow.activeWeekStreak).toBe(2);
  });

  it('agrège toutes les sessions en période "all_time"', () => {
    const league = computeFriendsLeague({
      viewerUserId: alex.id,
      profiles: [alex, lucas, emma],
      bundles: [sJan, sDec, sWaitingJan],
      period: 'all_time',
      now,
    });

    expect(league.period).toBe('all_time');
    expect(league.periodLabel).toBe('Tout temps');

    const alexRow = league.members.find((m) => m.profile.id === alex.id)!;
    const emmaRow = league.members.find((m) => m.profile.id === emma.id)!;

    // Alex : 2h (jan) + 4h (déc) = 6h, 40 + 180 = 220 reps, 1 MVP (déc), top exo = Squats (180 > 40)
    expect(alexRow.totalSessions).toBe(2);
    expect(alexRow.completedSessions).toBe(2);
    expect(alexRow.totalHoursPlayed).toBe(6);
    expect(alexRow.totalReps).toBe(220);
    expect(alexRow.totalActions).toBe(3);
    expect(alexRow.mvpWinsCount).toBe(1);
    expect(alexRow.topExerciseLabel).toBe('Squats');

    // Emma : 2 sessions (sDec 4h + sWaitingJan 0h), 60 squats
    expect(emmaRow.totalSessions).toBe(2);
    expect(emmaRow.completedSessions).toBe(1);
    expect(emmaRow.totalHoursPlayed).toBe(4);
    expect(emmaRow.totalReps).toBe(60);
    expect(emmaRow.topExerciseLabel).toBe('Squats');
  });

  it('dédoublonne les profils transmis en double', () => {
    const league = computeFriendsLeague({
      viewerUserId: alex.id,
      profiles: [alex, alex, lucas],
      bundles: [sJan],
      period: 'month',
      now,
    });
    expect(league.members).toHaveLength(2);
  });
});

describe('sortLeagueMembers', () => {
  const rowA: LeagueMemberRow = {
    profile: makeProfile('u-a', 'Alice'),
    isSelf: true,
    totalSessions: 4,
    completedSessions: 4,
    totalHoursPlayed: 12.5,
    totalReps: 300,
    totalActions: 25,
    activeWeekStreak: 2,
    mvpWinsCount: 1,
    topExerciseLabel: 'Pompes',
  };

  const rowB: LeagueMemberRow = {
    profile: makeProfile('u-b', 'Bastien'),
    isSelf: false,
    totalSessions: 2,
    completedSessions: 2,
    totalHoursPlayed: 6.0,
    totalReps: 950,
    totalActions: 40,
    activeWeekStreak: 5,
    mvpWinsCount: 2,
    topExerciseLabel: 'Squats',
  };

  const rowC: LeagueMemberRow = {
    profile: makeProfile('u-c', 'Camille'),
    isSelf: false,
    totalSessions: 6,
    completedSessions: 5,
    totalHoursPlayed: 12.5,
    totalReps: 120,
    totalActions: 15,
    activeWeekStreak: 1,
    mvpWinsCount: 0,
    topExerciseLabel: 'Gainage',
  };

  const input = [rowA, rowB, rowC];

  it('trie par heures avec départage sur le nombre de sessions sans muter le tableau', () => {
    const sorted = sortLeagueMembers(input, 'hours');
    expect(sorted.map((r) => r.profile.id)).toEqual(['u-c', 'u-a', 'u-b']);
    expect(input.map((r) => r.profile.id)).toEqual(['u-a', 'u-b', 'u-c']);
  });

  it('trie par répétitions décroissantes', () => {
    const sorted = sortLeagueMembers(input, 'reps');
    expect(sorted.map((r) => r.profile.id)).toEqual(['u-b', 'u-a', 'u-c']);
  });

  it('trie par sessions décroissantes', () => {
    const sorted = sortLeagueMembers(input, 'sessions');
    expect(sorted.map((r) => r.profile.id)).toEqual(['u-c', 'u-a', 'u-b']);
  });

  it('trie par série hebdomadaire active décroissante', () => {
    const sorted = sortLeagueMembers(input, 'streak');
    expect(sorted.map((r) => r.profile.id)).toEqual(['u-b', 'u-a', 'u-c']);
  });

  it('départage proprement à égalité parfaite sur le pseudo (ordre alphabétique FR)', () => {
    const tied1: LeagueMemberRow = {
      profile: makeProfile('u-z', 'Zoé'),
      isSelf: false,
      totalSessions: 0,
      completedSessions: 0,
      totalHoursPlayed: 0,
      totalReps: 0,
      totalActions: 0,
      activeWeekStreak: 0,
      mvpWinsCount: 0,
      topExerciseLabel: null,
    };
    const tied2: LeagueMemberRow = {
      ...tied1,
      profile: makeProfile('u-e', 'Émile'),
    };
    const sorted = sortLeagueMembers([tied1, tied2], 'hours');
    expect(sorted.map((r) => r.profile.id)).toEqual(['u-e', 'u-z']);
  });
});
