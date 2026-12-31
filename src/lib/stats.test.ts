import { describe, expect, it } from 'vitest';
import {
  canLogProgressForSession,
  computeChallengeRatioForViewer,
  computeChallengeTargetPace,
  computeExerciseTotals,
  computeGlobalStats,
  computeHourlyActivity,
  computeSessionBadges,
  computeSessionGlobalPace,
  computeStandings,
  computeVictorySummary,
  detectPersonalRecord,
  getChallengePooledValue,
  getChallengeValueForTarget,
  getCurrentPhotoSlot,
  getEffectiveChallengeTarget,
  getNextPhotoSlotCountdown,
  getSessionElapsedSeconds,
  getSessionRemainingSeconds,
  getUserContributionForChallenge,
  isSessionFullyCompleted,
  sortChallengesByCompletion,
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
        exercise_id: 'pushups',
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
        exercise_id: 'plank',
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
        exercise_id: null,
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
    expect(global.totalReps).toBe(200);
    expect(global.totalTimerSeconds).toBe(300);
    expect(global.mvpWins).toBe(0); // session active, pas encore terminée
    expect(global.bestCounterSet?.value).toBe(200);
    expect(global.bestTimerHold?.seconds).toBe(300);
    expect(global.friendStats).toHaveLength(1);
    expect(global.friendStats[0].friend.id).toBe('u2');
    expect(global.friendStats[0].sessionsTogether).toBe(1);

    const completedBundle: SessionBundle = {
      ...bundle,
      session: { ...bundle.session, status: 'completed', ended_at: '2026-12-29T18:00:00Z' },
    };
    const globalU1Completed = computeGlobalStats('u1', [completedBundle]);
    const globalU2Completed = computeGlobalStats('u2', [completedBundle]);
    expect(globalU1Completed.completedSessions).toBe(1);
    expect(globalU1Completed.mvpWins).toBe(0); // u2 mène 100 pts vs 93 pts
    expect(globalU2Completed.mvpWins).toBe(1);
    expect(computeGlobalStats('u2', [bundle]).mvpWins).toBe(0); // pas encore terminée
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
    expect(pace4h?.status).toBe('active');
    expect(pace4h?.isUnderOneHour).toBe(false);
    expect(pace4h?.perPersonLabel).toBeNull();
    expect(pace4h?.label).toBe('Il reste 4h → 45 pompes/h pour finir');

    // Moins d'1h restante : affichage du reste concret
    const pace30m = computeChallengeTargetPace({
      challenge: pompes,
      currentValue: 350,
      effectiveTarget: 400,
      remainingSeconds: 30 * 60,
      sessionStatus: 'active',
    });
    expect(pace30m?.isUnderOneHour).toBe(true);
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

    // Défi dépassé -> null
    expect(
      computeChallengeTargetPace({
        challenge: pompes,
        currentValue: 450,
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

  it('handles all challenge types, statuses, boundaries, and coop vs solo pace splits', () => {
    const bundle = makeBundle();
    const pompes = bundle.challenges[0]; // counter
    const gainage = bundle.challenges[1]; // timer
    const photo = bundle.challenges[2]; // photo_periodic
    const boolChallenge = {
      ...pompes,
      id: 'c-bool',
      title: 'Finir Minecraft',
      type: 'boolean' as const,
      target_value: 1,
      unit: '',
    };
    const unitlessCounter = { ...pompes, id: 'c-unitless', unit: '' };

    // 1. Boolean challenge -> always null
    expect(
      computeChallengeTargetPace({
        challenge: boolChallenge,
        currentValue: 0,
        effectiveTarget: 1,
        remainingSeconds: 5 * 3600,
        sessionStatus: 'active',
      }),
    ).toBeNull();

    // 2. Remaining seconds <= 0 or effectiveTarget <= 0 -> null
    for (const badRemaining of [0, -120, Number.NaN]) {
      expect(
        computeChallengeTargetPace({
          challenge: pompes,
          currentValue: 0,
          effectiveTarget: 400,
          remainingSeconds: badRemaining,
          sessionStatus: 'active',
        }),
      ).toBeNull();
    }
    for (const badTarget of [0, -50, Number.NaN]) {
      expect(
        computeChallengeTargetPace({
          challenge: pompes,
          currentValue: -10,
          effectiveTarget: badTarget,
          remainingSeconds: 3600,
          sessionStatus: 'active',
        }),
      ).toBeNull();
    }

    // 3. Photo periodic: >= 1h (plural, singular, low rate without 0.5 inflation) and < 1h
    const photoPlural = computeChallengeTargetPace({
      challenge: photo,
      currentValue: 3,
      effectiveTarget: 10,
      remainingSeconds: 5 * 3600,
      sessionStatus: 'active',
      groupSize: 4,
    });
    expect(photoPlural?.ratePerHour).toBe(1.4);
    expect(photoPlural?.perPersonLabel).toBeNull();
    expect(photoPlural?.label).toBe('Il reste 5h → 1.4 photos/h pour finir');

    const photoLowRate = computeChallengeTargetPace({
      challenge: photo,
      currentValue: 9,
      effectiveTarget: 10,
      remainingSeconds: 10 * 3600,
      sessionStatus: 'active',
    });
    expect(photoLowRate?.ratePerHour).toBe(0.1);
    expect(photoLowRate?.label).toBe('Il reste 10h → 0.1 photo/h pour finir');

    const photoUnderHour = computeChallengeTargetPace({
      challenge: photo,
      currentValue: 8,
      effectiveTarget: 10,
      remainingSeconds: 25 * 60,
      sessionStatus: 'active',
    });
    expect(photoUnderHour?.label).toBe('Il reste 25 min → encore 2 photos');

    const photoOneLeft = computeChallengeTargetPace({
      challenge: photo,
      currentValue: 9,
      effectiveTarget: 10,
      remainingSeconds: 45,
      sessionStatus: 'active',
    });
    expect(photoOneLeft?.label).toBe('Il reste 1 min → encore 1 photo');

    // 4. Waiting status (>= 1h and < 1h)
    const waitingCounter = computeChallengeTargetPace({
      challenge: pompes,
      currentValue: 0,
      effectiveTarget: 1600, // coop 4 players x 400
      remainingSeconds: 10 * 3600,
      sessionStatus: 'waiting',
      groupSize: 4,
    });
    expect(waitingCounter?.status).toBe('waiting');
    expect(waitingCounter?.ratePerHour).toBe(160);
    expect(waitingCounter?.perPersonRatePerHour).toBe(40);
    expect(waitingCounter?.label).toBe('Prévu sur 10h → 160 pompes/h conseillé');
    expect(waitingCounter?.perPersonLabel).toBe('soit ~40 pompes/h par pers.');

    const waitingShortTimer = computeChallengeTargetPace({
      challenge: gainage,
      currentValue: 0,
      effectiveTarget: 600,
      remainingSeconds: 45 * 60,
      sessionStatus: 'waiting',
      groupSize: 2,
    });
    expect(waitingShortTimer?.label).toBe('Prévu sur 45 min → 10 min à tenir');
    expect(waitingShortTimer?.perPersonLabel).toBe('soit ~5 min/pers.');

    const waitingShortPhoto = computeChallengeTargetPace({
      challenge: photo,
      currentValue: 0,
      effectiveTarget: 2,
      remainingSeconds: 30 * 60,
      sessionStatus: 'waiting',
    });
    expect(waitingShortPhoto?.label).toBe('Prévu sur 30 min → 2 photos à prendre');

    // 5. Paused status (>= 1h with minutes >= 5, and < 1h)
    const pausedPace = computeChallengeTargetPace({
      challenge: pompes,
      currentValue: 400,
      effectiveTarget: 1600,
      remainingSeconds: 6 * 3600 + 40 * 60,
      sessionStatus: 'paused',
      groupSize: 4,
    });
    expect(pausedPace?.status).toBe('paused');
    expect(pausedPace?.label).toBe('En pause (6h40) → 180 pompes/h pour finir');
    expect(pausedPace?.perPersonLabel).toBe('soit ~45 pompes/h par pers.');

    const pausedUnderHour = computeChallengeTargetPace({
      challenge: gainage,
      currentValue: 600,
      effectiveTarget: 900,
      remainingSeconds: 20 * 60,
      sessionStatus: 'paused',
      groupSize: 1,
    });
    expect(pausedUnderHour?.label).toBe('En pause (20 min) → encore 5 min à tenir');
    expect(pausedUnderHour?.perPersonLabel).toBeNull();

    // 6. Coop pooled target vs competitive_solo (groupSize = 1), exact 1h boundary & unitless counter
    const coopTarget = getEffectiveChallengeTarget(pompes, 'coop', 4);
    const soloTarget = getEffectiveChallengeTarget(pompes, 'competitive_solo', 4);
    expect(coopTarget).toBe(1600);
    expect(soloTarget).toBe(400);

    const coopExact1h = computeChallengeTargetPace({
      challenge: pompes,
      currentValue: 1200,
      effectiveTarget: coopTarget,
      remainingSeconds: 3600,
      sessionStatus: 'active',
      groupSize: 4,
    });
    expect(coopExact1h?.isUnderOneHour).toBe(false);
    expect(coopExact1h?.label).toBe('Il reste 1h → 400 pompes/h pour finir');
    expect(coopExact1h?.perPersonLabel).toBe('soit ~100 pompes/h par pers.');

    const soloExact1h = computeChallengeTargetPace({
      challenge: unitlessCounter,
      currentValue: 300,
      effectiveTarget: soloTarget,
      remainingSeconds: 3600 + 2 * 60, // mins < 5 -> "1h"
      sessionStatus: 'active',
      groupSize: 1,
    });
    expect(soloExact1h?.label).toBe('Il reste 1h → 97/h pour finir');
    expect(soloExact1h?.perPersonLabel).toBeNull();

    // 7. Timer under 1h with coop split
    const coopTimerShort = computeChallengeTargetPace({
      challenge: gainage,
      currentValue: 120,
      effectiveTarget: 360,
      remainingSeconds: 15 * 60,
      sessionStatus: 'active',
      groupSize: 2,
    });
    expect(coopTimerShort?.label).toBe('Il reste 15 min → encore 4 min à tenir');
    expect(coopTimerShort?.perPersonRemainingValue).toBe(120);
    expect(coopTimerShort?.perPersonLabel).toBe('soit ~2 min/pers.');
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

  it('orders completed challenges at the bottom while preserving relative order', () => {
    const bundle = makeBundle();
    const [pompes, gainage, photo] = bundle.challenges;
    const completionMap = new Map<string, boolean>([
      [pompes.id, true],
      [gainage.id, false],
      [photo.id, true],
    ]);

    const result = sortChallengesByCompletion(bundle.challenges, completionMap);
    expect(result.active.map((c) => c.id)).toEqual([gainage.id]);
    expect(result.completed.map((c) => c.id)).toEqual([pompes.id, photo.id]);
    expect(result.ordered.map((c) => c.id)).toEqual([gainage.id, pompes.id, photo.id]);
    // Does not mutate input array
    expect(bundle.challenges.map((c) => c.id)).toEqual([pompes.id, gainage.id, photo.id]);
  });

  it('computes challenge completion ratio for viewer ignoring soft-deleted logs', () => {
    const bundle = makeBundle();
    const [pompes, gainage] = bundle.challenges;
    // u1 (team Alpha, size 1) has 200 active pompes (+ 999 soft-deleted ignored) vs target 400
    expect(computeChallengeRatioForViewer(bundle, pompes, 'u1')).toBeCloseTo(0.5);
    // u2 (team Beta, size 1) already has 400 pompes (100%) and 0s gainage (0%)
    expect(computeChallengeRatioForViewer(bundle, pompes, 'u2')).toBe(1);
    expect(computeChallengeRatioForViewer(bundle, gainage, 'u2')).toBe(0);

    // Adding 200 more completes the challenge for u1
    bundle.logs.push({
      id: 'l-finish',
      session_id: 's1',
      challenge_id: pompes.id,
      user_id: 'u1',
      delta_value: 200,
      slot_index: null,
      note: null,
      photo_path: null,
      created_at: '2026-12-29T11:00:00Z',
      deleted_at: null,
    });
    expect(computeChallengeRatioForViewer(bundle, pompes, 'u1')).toBe(1);
  });

  it('computes global session pace (ahead, on_track, behind, waiting, completed)', () => {
    const bundle = makeBundle();
    // 5h elapsed out of 10h -> 50% time elapsed
    const halfTimeMs = new Date('2026-12-29T15:00:00Z').getTime();

    const ahead = computeSessionGlobalPace(bundle.session, 62, halfTimeMs);
    expect(ahead.status).toBe('ahead');
    expect(ahead.deltaPct).toBe(12);
    expect(ahead.label).toBe('En avance (+12%)');

    const onTrack = computeSessionGlobalPace(bundle.session, 52, halfTimeMs);
    expect(onTrack.status).toBe('on_track');
    expect(onTrack.label).toBe('Dans le rythme');

    const behind = computeSessionGlobalPace(bundle.session, 38, halfTimeMs);
    expect(behind.status).toBe('behind');
    expect(behind.deltaPct).toBe(-12);
    expect(behind.label).toBe('En retard (-12%)');

    const done = computeSessionGlobalPace(bundle.session, 100, halfTimeMs);
    expect(done.status).toBe('completed');
    expect(done.label).toBe('Objectif 100 % atteint !');

    const waiting = computeSessionGlobalPace({ ...bundle.session, status: 'waiting' }, 0, halfTimeMs);
    expect(waiting.status).toBe('waiting');
  });

  it('computes next photo slot countdown while ignoring soft-deleted photo logs', () => {
    const bundle = makeBundle();
    const photoCh = bundle.challenges[2]; // 10 slots, 60 min each
    // 1h40 elapsed -> current slot is H2 (60..120m), next slot is H3 in 20 min (1200s)
    const nowMs = new Date('2026-12-29T11:40:00Z').getTime();

    // Add a soft-deleted H2 log that must be ignored
    bundle.logs.push({
      id: 'l-photo-deleted',
      session_id: 's1',
      challenge_id: photoCh.id,
      user_id: 'u1',
      delta_value: 1,
      slot_index: 2,
      note: null,
      photo_path: 's1/u1/h2.webp',
      created_at: '2026-12-29T11:10:00Z',
      deleted_at: '2026-12-29T11:11:00Z',
    });

    const cd = getNextPhotoSlotCountdown(bundle.session, photoCh, bundle.logs, nowMs);
    expect(cd).not.toBeNull();
    expect(cd?.currentSlot).toBe(2);
    expect(cd?.currentSlotFilled).toBe(false);
    expect(cd?.nextSlot).toBe(3);
    expect(cd?.secondsUntilNextSlot).toBe(20 * 60);

    // Non-photo challenge returns null
    expect(getNextPhotoSlotCountdown(bundle.session, bundle.challenges[0], bundle.logs, nowMs)).toBeNull();
  });

  it('aggregates canonical exercise totals without spelling duplicates and ignores soft-deleted logs', () => {
    const base = makeBundle();
    const s2: SessionBundle = {
      ...base,
      session: { ...base.session, id: 's2', title: 'Session Variantes' },
      challenges: [
        {
          id: 'c-var-pompe',
          session_id: 's2',
          exercise_id: null,
          title: '50 pompe',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 50,
          unit: 'pompe',
          quick_steps: [10],
          points: 100,
          interval_minutes: null,
          sort_order: 0,
          created_at: base.session.created_at,
        },
        {
          id: 'c-var-pushups',
          session_id: 's2',
          exercise_id: null,
          title: '100 Push-Ups',
          category: 'sport',
          scope: 'individual',
          type: 'counter',
          target_value: 100,
          unit: 'push-ups',
          quick_steps: [10],
          points: 100,
          interval_minutes: null,
          sort_order: 1,
          created_at: base.session.created_at,
        },
        {
          id: 'c-var-plank',
          session_id: 's2',
          exercise_id: null,
          title: '5 min Plank',
          category: 'sport',
          scope: 'individual',
          type: 'timer',
          target_value: 300,
          unit: 'min',
          quick_steps: [60],
          points: 100,
          interval_minutes: null,
          sort_order: 2,
          created_at: base.session.created_at,
        },
      ],
      logs: [
        {
          id: 'lv1',
          session_id: 's2',
          challenge_id: 'c-var-pompe',
          user_id: 'u1',
          delta_value: 30,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-30T10:00:00Z',
          deleted_at: null,
        },
        {
          id: 'lv2',
          session_id: 's2',
          challenge_id: 'c-var-pushups',
          user_id: 'u1',
          delta_value: 70,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-30T10:15:00Z',
          deleted_at: null,
        },
        {
          id: 'lv-deleted',
          session_id: 's2',
          challenge_id: 'c-var-pushups',
          user_id: 'u1',
          delta_value: 5000,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-30T10:20:00Z',
          deleted_at: '2026-12-30T10:21:00Z',
        },
        {
          id: 'lv3',
          session_id: 's2',
          challenge_id: 'c-var-plank',
          user_id: 'u1',
          delta_value: 120,
          slot_index: null,
          note: null,
          photo_path: null,
          created_at: '2026-12-30T10:30:00Z',
          deleted_at: null,
        },
      ],
    };

    const totals = computeExerciseTotals('u1', [base, s2]);
    const pushups = totals.find((t) => t.exerciseId === 'pushups');
    const plank = totals.find((t) => t.exerciseId === 'plank');

    // base has 200 pompes (plus 999 soft-deleted) + s2 has 30 pompe + 70 Push-Ups (plus 5000 soft-deleted) = 300
    expect(totals).toHaveLength(2);
    expect(pushups).toMatchObject({
      key: 'pushups',
      exerciseId: 'pushups',
      label: 'Pompes',
      kind: 'counter',
      unit: 'pompes',
      total: 300,
      sessionsCount: 2,
      logsCount: 3,
    });
    // base has 300s gainage + s2 has 120s Plank = 420s
    expect(plank).toMatchObject({
      key: 'plank',
      exerciseId: 'plank',
      label: 'Gainage',
      kind: 'timer',
      unit: 's',
      total: 420,
      sessionsCount: 2,
      logsCount: 2,
    });

    // Global stats exposes the same deduplicated totalsByExercise
    const global = computeGlobalStats('u1', [base, s2]);
    expect(global.totalsByExercise).toEqual(totals);
  });

  it('detects 100% completion across coop, competitive_solo, competitive_teams, empty challenges and soft-deleted logs', () => {
    const start = '2026-12-29T10:00:00Z';

    // 1. Session vide (challenges: []) -> false
    const emptyBundle = makeBundle();
    emptyBundle.challenges = [];
    emptyBundle.logs = [];
    expect(isSessionFullyCompleted(emptyBundle)).toBe(false);

    // 2. Mode coop : collectif + individuel mutualisé (partiel -> false, 100% -> true)
    const coopBundle = makeBundle();
    coopBundle.session.mode = 'coop';
    coopBundle.challenges = [
      coopBundle.challenges[0], // individual counter 400 x 2 = 800
      {
        ...coopBundle.challenges[2],
        id: 'c-bool-coop',
        title: 'Boss final',
        scope: 'collective',
        type: 'boolean',
        target_value: 1,
        unit: '',
      },
    ];
    coopBundle.logs = [
      {
        id: 'coop-p1',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u1',
        delta_value: 500,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
      {
        id: 'coop-p2',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u2',
        delta_value: 299,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
      {
        id: 'coop-bool',
        session_id: 's1',
        challenge_id: 'c-bool-coop',
        user_id: 'u1',
        delta_value: 1,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
    ];
    // 799/800 pompes -> ne doit PAS passer à true malgré l'arrondi 100% éventuel
    expect(isSessionFullyCompleted(coopBundle)).toBe(false);

    // Compléter la dernière pompe -> true
    coopBundle.logs.push({
      id: 'coop-last',
      session_id: 's1',
      challenge_id: 'c-pompes',
      user_id: 'u2',
      delta_value: 1,
      slot_index: null,
      note: null,
      photo_path: null,
      created_at: start,
      deleted_at: null,
    });
    expect(isSessionFullyCompleted(coopBundle)).toBe(true);

    // Soft-delete d'un log faisant retomber sous 100 % -> false
    coopBundle.logs[coopBundle.logs.length - 1].deleted_at = '2026-12-29T10:05:00Z';
    expect(isSessionFullyCompleted(coopBundle)).toBe(false);

    // 3. Mode competitive_solo : 1 seul participant fini -> false ; tous les participants finis -> true
    const soloBundle = makeBundle();
    soloBundle.session.mode = 'competitive_solo';
    soloBundle.challenges = [soloBundle.challenges[0]]; // 400 pompes individual
    soloBundle.logs = [
      {
        id: 'solo-u1',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u1',
        delta_value: 400,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
    ];
    expect(isSessionFullyCompleted(soloBundle)).toBe(false);

    soloBundle.logs.push({
      id: 'solo-u2',
      session_id: 's1',
      challenge_id: 'c-pompes',
      user_id: 'u2',
      delta_value: 400,
      slot_index: null,
      note: null,
      photo_path: null,
      created_at: start,
      deleted_at: null,
    });
    expect(isSessionFullyCompleted(soloBundle)).toBe(true);

    // Soft-delete du log de u2 -> false
    soloBundle.logs[1].deleted_at = '2026-12-29T10:10:00Z';
    expect(isSessionFullyCompleted(soloBundle)).toBe(false);

    // 4. Mode competitive_teams : 1 seule équipe finie (même avec surplus) -> false ; toutes les équipes finies -> true
    const teamBundle = makeBundle();
    teamBundle.session.mode = 'competitive_teams';
    teamBundle.challenges = [
      teamBundle.challenges[0], // 400 pompes individual (Alpha: 400, Beta: 400)
      {
        ...teamBundle.challenges[2],
        id: 'c-bool-team',
        title: 'Victoire équipe',
        scope: 'collective',
        type: 'boolean',
        target_value: 1,
        unit: '',
      },
    ];
    teamBundle.logs = [
      {
        id: 'team-a-pompes',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u1', // Alpha
        delta_value: 900, // dépasse 2x l'objectif global mais Beta est à 0 !
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
      {
        id: 'team-a-bool',
        session_id: 's1',
        challenge_id: 'c-bool-team',
        user_id: 'u1', // Alpha
        delta_value: 1,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
    ];
    expect(isSessionFullyCompleted(teamBundle)).toBe(false);

    // Beta complète aussi ses défis -> true
    teamBundle.logs.push(
      {
        id: 'team-b-pompes',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u2', // Beta
        delta_value: 400,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
      {
        id: 'team-b-bool',
        session_id: 's1',
        challenge_id: 'c-bool-team',
        user_id: 'u2', // Beta
        delta_value: 1,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
    );
    expect(isSessionFullyCompleted(teamBundle)).toBe(true);

    // Soft-delete d'un log de Beta -> false
    teamBundle.logs[teamBundle.logs.length - 1].deleted_at = '2026-12-29T10:15:00Z';
    expect(isSessionFullyCompleted(teamBundle)).toBe(false);
  });

  it('computes victory summary with elapsed time, saved time and top-3 podium', () => {
    const start = '2026-12-29T10:00:00Z';

    // Mode competitive_teams : podium des équipes + temps réalisé/économisé
    const teamBundle = makeBundle();
    teamBundle.session.mode = 'competitive_teams';
    teamBundle.session.status = 'completed';
    teamBundle.session.started_at = null;
    teamBundle.session.ended_at = '2026-12-29T13:30:00Z';
    teamBundle.session.elapsed_seconds_before_pause = 3.5 * 3600; // 3h30 sur 10h
    teamBundle.challenges = [teamBundle.challenges[0]];
    teamBundle.logs = [
      {
        id: 'v-1',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u1', // Alpha
        delta_value: 400,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
      {
        id: 'v-2',
        session_id: 's1',
        challenge_id: 'c-pompes',
        user_id: 'u2', // Beta
        delta_value: 400,
        slot_index: null,
        note: null,
        photo_path: null,
        created_at: start,
        deleted_at: null,
      },
    ];

    const teamSummary = computeVictorySummary(teamBundle);
    expect(teamSummary.elapsedSeconds).toBe(12600);
    expect(teamSummary.savedSeconds).toBe(36000 - 12600);
    expect(teamSummary.completedInstances).toBe(2);
    expect(teamSummary.totalInstances).toBe(2);
    expect(teamSummary.podiumKind).toBe('teams');
    expect(teamSummary.podium).toHaveLength(2);
    expect(teamSummary.podium[0].rank).toBe(1);
    expect(teamSummary.podium[0].completionPct).toBe(100);
    expect(teamSummary.totalPoints).toBe(200);

    // Mode coop avec 4 participants : podium plafonné à top 3, trié par points
    const coopBundle = makeBundle();
    coopBundle.session.mode = 'coop';
    coopBundle.session.status = 'active';
    coopBundle.participants.push(
      {
        id: 'p3',
        session_id: 's1',
        user_id: 'u3',
        team_name: null,
        role: 'member',
        joined_at: start,
        profile: { id: 'u3', display_name: 'Emma', avatar_url: null, friend_code: 'EMMA#0003', created_at: start },
      },
      {
        id: 'p4',
        session_id: 's1',
        user_id: 'u4',
        team_name: null,
        role: 'member',
        joined_at: start,
        profile: { id: 'u4', display_name: 'Hugo', avatar_url: null, friend_code: 'HUGO#0004', created_at: start },
      },
    );
    coopBundle.challenges = [coopBundle.challenges[0]]; // 400 x 4 = 1600
    coopBundle.logs = [
      { id: 'c1', session_id: 's1', challenge_id: 'c-pompes', user_id: 'u3', delta_value: 700, slot_index: null, note: null, photo_path: null, created_at: start, deleted_at: null },
      { id: 'c2', session_id: 's1', challenge_id: 'c-pompes', user_id: 'u1', delta_value: 500, slot_index: null, note: null, photo_path: null, created_at: start, deleted_at: null },
      { id: 'c3', session_id: 's1', challenge_id: 'c-pompes', user_id: 'u2', delta_value: 300, slot_index: null, note: null, photo_path: null, created_at: start, deleted_at: null },
      { id: 'c4', session_id: 's1', challenge_id: 'c-pompes', user_id: 'u4', delta_value: 100, slot_index: null, note: null, photo_path: null, created_at: start, deleted_at: null },
    ];

    const nowMs = new Date('2026-12-29T12:00:00Z').getTime(); // 2h écoulées
    const coopSummary = computeVictorySummary(coopBundle, nowMs);
    expect(coopSummary.elapsedSeconds).toBe(7200);
    expect(coopSummary.savedSeconds).toBe(28800);
    expect(coopSummary.podiumKind).toBe('participants');
    expect(coopSummary.podium).toHaveLength(3);
    expect(coopSummary.podium.map((e) => e.name)).toEqual(['Emma', 'Alex', 'Lucas']);
    expect(coopSummary.podium.map((e) => e.rank)).toEqual([1, 2, 3]);
    expect(coopSummary.totalPoints).toBe(400);
  });
});

