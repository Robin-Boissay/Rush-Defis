import { describe, expect, it } from 'vitest';
import {
  canLogProgressForSession,
  computeChallengeTargetPace,
  computeGlobalStats,
  computeHourlyActivity,
  computeSessionBadges,
  computeStandings,
  detectPersonalRecord,
  getChallengePooledValue,
  getChallengeValueForTarget,
  getCurrentPhotoSlot,
  getEffectiveChallengeTarget,
  getSessionElapsedSeconds,
  getSessionRemainingSeconds,
  getUserContributionForChallenge,
} from './stats';
import type { SessionBundle } from '../types';

function makeBundle(): SessionBundle {
  const start = new Date('2026-12-29T10:00:00Z').toISOString();
  return {
    session: {
      id: 's1',
      host_id: 'u1',
      title: 'Marathon 10h',
      description: null,
      mode: 'competitive_teams',
      status: 'active',
      duration_seconds: 10 * 3600,
      started_at: start,
      paused_at: null,
      ended_at: null,
      elapsed_seconds_before_pause: 0,
      invite_code: 'RUSH-TEST',
      is_template: false,
      created_at: start,
    },
    participants: [
      {
        id: 'p1',
        session_id: 's1',
        user_id: 'u1',
        team_name: 'Alpha',
        role: 'host',
        joined_at: start,
        profile: { id: 'u1', display_name: 'Alex', avatar_url: null, friend_code: 'ALEX#0001', created_at: start },
      },
      {
        id: 'p2',
        session_id: 's1',
        user_id: 'u2',
        team_name: 'Beta',
        role: 'member',
        joined_at: start,
        profile: { id: 'u2', display_name: 'Lucas', avatar_url: null, friend_code: 'LUCA#0002', created_at: start },
      },
    ],
    challenges: [
      {
        id: 'c-pompes',
        session_id: 's1',
        title: '400 pompes',
        category: 'sport',
        scope: 'individual',
        type: 'counter',
        target_value: 400,
        unit: 'pompes',
        quick_steps: [10, 20],
        points: 100,
        interval_minutes: null,
        sort_order: 0,
        created_at: start,
      },
      {
        id: 'c-gainage',
        session_id: 's1',
        title: '15 min gainage',
        category: 'sport',
        scope: 'individual',
        type: 'timer',
        target_value: 900,
        unit: 'min',
        quick_steps: [60],
        points: 100,
        interval_minutes: null,
        sort_order: 1,
        created_at: start,
      },
      {
        id: 'c-photo',
        session_id: 's1',
        title: '1 photo / heure',
        category: 'fun',
        scope: 'collective',
        type: 'photo_periodic',
        target_value: 10,
        unit: 'photos',
        quick_steps: [1],
        points: 100,
        interval_minutes: 60,
        sort_order: 2,
        created_at: start,
      },
    ],
    logs: [
      {
        id: 'l1',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u1',
        delta_value: 200,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-29T10:30:00Z',
        deleted_at: null,
      },
      {
        id: 'l2-undone',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u1',
        delta_value: 999,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-29T10:35:00Z',
        deleted_at: '2026-12-29T10:36:00Z',
      },
      {
        id: 'l3',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u2',
        delta_value: 400,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-29T11:15:00Z',
        deleted_at: null,
      },
      {
        id: 'l4',
        session_id: 's1',
        challenge_id: 'c-gainage',
        user_id: 'u1',
        delta_value: 300,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-29T11:45:00Z',
        deleted_at: null,
      },
      {
        id: 'l5',
        session_id: 's1',
        challenge_id: 'c-photo',
        user_id: 'u1',
        delta_value: 1,
        slot_index: 1,
        note: 'H1',
        photo_path: 's1/u1/h1.webp',
        created_at: '2026-12-29T10:15:00Z',
        deleted_at: null,
      },
    ],
  };
}

describe('RushDéfis stats engine', () => {
  it('computes elapsed, remaining seconds and current photo slot accurately', () => {
    const bundle = makeBundle();
    const nowMs = new Date('2026-12-29T12:30:00Z').getTime(); // 2h30 elapsed
    expect(getSessionElapsedSeconds(bundle.session, nowMs)).toBe(9000);
    expect(getSessionRemainingSeconds(bundle.session, nowMs)).toBe(36000 - 9000);
    expect(getCurrentPhotoSlot(bundle.session, bundle.challenges[2], nowMs)).toBe(3);
  });

  it('ignores soft-deleted logs (Undo) when computing challenge values', () => {
    const bundle = makeBundle();
    const u1Pompes = getChallengeValueForTarget(bundle.challenges[0], bundle.logs, { userId: 'u1' });
    expect(u1Pompes).toBe(200);
  });

  it('computes participant & team standings cleanly', () => {
    const bundle = makeBundle();
    const standings = computeStandings(bundle);
    expect(standings.participants).toHaveLength(2);
    expect(standings.teams).toHaveLength(2);
    // u2 completed 400/400 pompes (100 pts), u1 has 200/400 pompes (50) + 300/900 gainage (33) + 1/10 photo (10) = 93 pts
    expect(standings.participants[0].userId).toBe('u2');
    expect(standings.participants[0].points).toBe(100);
    expect(standings.participants[1].userId).toBe('u1');
    expect(standings.participants[1].points).toBe(93);
  });

  it('buckets hourly activity and awards badges', () => {
    const bundle = makeBundle();
    const hourly = computeHourlyActivity(bundle);
    expect(hourly).toHaveLength(10);
    expect(hourly[0].reps).toBe(200); // H1
    expect(hourly[1].reps).toBe(400); // H2
    expect(hourly[0].photos).toBe(1);

    const badges = computeSessionBadges(bundle);
    expect(badges.some((b) => b.id === 'mvp' && b.userId === 'u2')).toBe(true);
    expect(badges.some((b) => b.id === 'timer-king' && b.userId === 'u1')).toBe(true);
    expect(badges.some((b) => b.id === 'photographer' && b.userId === 'u1')).toBe(true);
  });

  it('pools per-person targets in coop mode (e.g. 400 x 2 = 800 split 600/200) while preserving personal stats', () => {
    const bundle = makeBundle();
    bundle.session.mode = 'coop';
    bundle.challenges = [bundle.challenges[0]]; // 400 pompes par personne
    bundle.logs = [
      {
        id: 'coop-1',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u1',
        delta_value: 600,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-29T10:30:00Z',
        deleted_at: null,
      },
      {
        id: 'coop-2',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u2',
        delta_value: 200,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: '2026-12-29T11:00:00Z',
        deleted_at: null,
      },
    ];

    const target = getEffectiveChallengeTarget(bundle.challenges[0], 'coop', 2);
    expect(target).toBe(800);
    expect(getChallengePooledValue(bundle.challenges[0], bundle.logs)).toBe(800);
    expect(getUserContributionForChallenge(bundle.challenges[0], bundle.logs, 'u1')).toBe(600);
    expect(getUserContributionForChallenge(bundle.challenges[0], bundle.logs, 'u2')).toBe(200);

    const standings = computeStandings(bundle);
    expect(standings.overallCompletionPct).toBe(100);
    expect(standings.completedChallengesCount).toBe(1);
    expect(standings.totalChallengeInstances).toBe(1);
    expect(standings.participants[0].userId).toBe('u1');
    expect(standings.participants[0].repsTotal).toBe(600);
    expect(standings.participants[1].repsTotal).toBe(200);
  });

  it('aggregates global user stats & friend head-to-head stats', () => {
    const bundle = makeBundle();
    const global = computeGlobalStats('u1', [bundle]);
    expect(global.totalSessions).toBe(1);
    expect(global.totalPhotos).toBe(1);
    expect(global.totalTimerSeconds).toBe(300);
    expect(global.bestCounterSet?.value).toBe(200);
    expect(global.bestTimerHold?.seconds).toBe(300);
    expect(global.friendStats).toHaveLength(1);
    expect(global.friendStats[0].friend.id).toBe('u2');
    expect(global.friendStats[0].sessionsTogether).toBe(1);
  });

  it('computes target pace per hour and handles <1h and completed challenges', () => {
    const bundle = makeBundle();
    const pompes = bundle.challenges[0]; // counter, unit = pompes
    const gainage = bundle.challenges[1]; // timer

    // 180 pompes restantes sur 4h -> 45 pompes/h
    const pace4h = computeChallengeTargetPace({
      challenge: pompes,
      currentValue: 220,
      effectiveTarget: 400,
      remainingSeconds: 4 * 3600,
      sessionStatus: 'active',
    });
    expect(pace4h).not.toBeNull();
    expect(pace4h?.ratePerHour).toBe(45);
    expect(pace4h?.label).toBe('Il reste 4h → 45 pompes/h pour finir');

    // Moins d'1h restante : affichage du reste concret
    const pace30m = computeChallengeTargetPace({
      challenge: pompes,
      currentValue: 350,
      effectiveTarget: 400,
      remainingSeconds: 30 * 60,
      sessionStatus: 'active',
    });
    expect(pace30m?.label).toBe('Il reste 30 min → encore 50 pompes pour finir');

    // Timer challenge : 600s restantes sur 4h -> 150s/h (2min 30s/h)
    const timerPace = computeChallengeTargetPace({
      challenge: gainage,
      currentValue: 300,
      effectiveTarget: 900,
      remainingSeconds: 4 * 3600,
      sessionStatus: 'active',
    });
    expect(timerPace?.label).toBe('Il reste 4h → 2min 30s/h pour finir');

    // Défi terminé -> null
    expect(
      computeChallengeTargetPace({
        challenge: pompes,
        currentValue: 400,
        effectiveTarget: 400,
        remainingSeconds: 4 * 3600,
        sessionStatus: 'active',
      }),
    ).toBeNull();

    // Session terminée -> null
    expect(
      computeChallengeTargetPace({
        challenge: pompes,
        currentValue: 100,
        effectiveTarget: 400,
        remainingSeconds: 4 * 3600,
        sessionStatus: 'completed',
      }),
    ).toBeNull();
  });

  it('detects live personal records while ignoring soft-deleted logs', () => {
    const bundle = makeBundle();
    const pompes = bundle.challenges[0];
    const gainage = bundle.challenges[1];

    // u1 a un log actif de 200 pompes (et un log annulé de 999 pompes qui doit être ignoré)
    const recordCounter = detectPersonalRecord({
      userId: 'u1',
      challenge: pompes,
      deltaValue: 250,
      bundles: [bundle],
    });
    expect(recordCounter).not.toBeNull();
    expect(recordCounter?.previousBest).toBe(200);
    expect(recordCounter?.value).toBe(250);

    // Pas de record si inférieur ou égal au meilleur précédent
    expect(
      detectPersonalRecord({
        userId: 'u1',
        challenge: pompes,
        deltaValue: 200,
        bundles: [bundle],
      }),
    ).toBeNull();

    // Record chrono (u1 a 300s sur gainage)
    const recordTimer = detectPersonalRecord({
      userId: 'u1',
      challenge: gainage,
      deltaValue: 360,
      bundles: [bundle],
    });
    expect(recordTimer).not.toBeNull();
    expect(recordTimer?.kind).toBe('timer');
    expect(recordTimer?.previousBest).toBe(300);

    // Pas de record si aucun historique préalable (u2 n'a jamais fait de gainage)
    expect(
      detectPersonalRecord({
        userId: 'u2',
        challenge: gainage,
        deltaValue: 120,
        bundles: [bundle],
      }),
    ).toBeNull();
  });

  it('blocks progress logging before session start (waiting) and after completion', () => {
    expect(canLogProgressForSession({ status: 'waiting' })).toBe(false);
    expect(canLogProgressForSession({ status: 'active' })).toBe(true);
    expect(canLogProgressForSession({ status: 'paused' })).toBe(true);
    expect(canLogProgressForSession({ status: 'completed' })).toBe(false);
  });
});
