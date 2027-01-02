import type { ExerciseDefinition, Profile, SessionBundle } from '../../types';
import {
  CANONICAL_EXERCISES,
  buildCustomExerciseKey,
  resolveCanonicalExercise,
} from '../exercises';
import { getSessionElapsedSeconds } from './clock';
import { computeStandings, getActiveLogs } from './standings';

export interface FriendStatsSummary {
  friend: Profile;
  sessionsTogether: number;
  avgCompletionTogether: number;
  myPointsTotal: number;
  friendPointsTotal: number;
  myRepsTotal: number;
  friendRepsTotal: number;
  lastPlayedAt: string;
}

export interface ExerciseTotal {
  key: string;
  exerciseId: string | null;
  label: string;
  kind: 'counter' | 'timer';
  unit: string;
  total: number;
  sessionsCount: number;
  logsCount: number;
}

/**
 * Agrège les cumuls d'un joueur par exercice canonique (compteurs + chronos),
 * en dédoublonnant automatiquement les variantes orthographiques / langues
 * (ex: "pompe", "Pompes", "push-ups" -> "Pompes") et en ignorant les logs soft-deleted.
 */
export function computeExerciseTotals(
  userId: string,
  bundles: SessionBundle[],
  catalog: ExerciseDefinition[] = CANONICAL_EXERCISES,
): ExerciseTotal[] {
  const map = new Map<
    string,
    {
      key: string;
      exerciseId: string | null;
      label: string;
      kind: 'counter' | 'timer';
      unit: string;
      total: number;
      sessionIds: Set<string>;
      logsCount: number;
    }
  >();

  for (const bundle of bundles) {
    const challengeById = new Map(bundle.challenges.map((c) => [c.id, c]));
    const myLogs = getActiveLogs(bundle.logs).filter((l) => l.user_id === userId);

    for (const log of myLogs) {
      const ch = challengeById.get(log.challenge_id);
      if (!ch || (ch.type !== 'counter' && ch.type !== 'timer')) continue;

      const val = Math.max(0, Number(log.delta_value));
      if (!Number.isFinite(val) || val <= 0) continue;

      const canonical = resolveCanonicalExercise(
        {
          exercise_id: ch.exercise_id,
          title: ch.title,
          unit: ch.unit,
          category: ch.category,
          type: ch.type,
        },
        catalog,
      );

      let key: string;
      let exerciseId: string | null;
      let label: string;
      let unit: string;

      if (canonical) {
        key = ch.type === canonical.default_type ? canonical.id : `${canonical.id}:${ch.type}`;
        exerciseId = canonical.id;
        label = canonical.name;
        unit = ch.type === 'timer' ? 's' : canonical.default_unit;
      } else {
        const rawLabel =
          ch.type === 'timer' ? ch.title.trim() : (ch.unit || ch.title).trim();
        key = buildCustomExerciseKey(ch.type, rawLabel);
        exerciseId = null;
        label = rawLabel || (ch.type === 'timer' ? 'Chrono' : 'Répétitions');
        unit = ch.type === 'timer' ? 's' : (ch.unit || 'reps').trim();
      }

      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          key,
          exerciseId,
          label,
          kind: ch.type,
          unit,
          total: val,
          sessionIds: new Set([bundle.session.id]),
          logsCount: 1,
        });
      } else {
        prev.total += val;
        prev.sessionIds.add(bundle.session.id);
        prev.logsCount += 1;
      }
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      key: entry.key,
      exerciseId: entry.exerciseId,
      label: entry.label,
      kind: entry.kind,
      unit: entry.unit,
      total: Math.round(entry.total),
      sessionsCount: entry.sessionIds.size,
      logsCount: entry.logsCount,
    }))
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'counter' ? -1 : 1;
      if (b.total !== a.total) return b.total - a.total;
      if (b.sessionsCount !== a.sessionsCount) return b.sessionsCount - a.sessionsCount;
      return a.label.localeCompare(b.label, 'fr');
    });
}

export interface GlobalUserStats {
  totalSessions: number;
  completedSessions: number;
  totalHoursPlayed: number;
  avgCompletionPct: number;
  totalActions: number;
  totalReps: number;
  totalPhotos: number;
  totalTimerSeconds: number;
  mvpWins: number;
  totalsByUnit: { unit: string; total: number }[];
  totalsByExercise: ExerciseTotal[];
  bestCounterSet: { value: number; unit: string; challengeTitle: string; sessionTitle: string } | null;
  bestTimerHold: { seconds: number; challengeTitle: string; sessionTitle: string } | null;
  friendStats: FriendStatsSummary[];
}

export function computeGlobalStats(userId: string, bundles: SessionBundle[]): GlobalUserStats {
  const myBundles = bundles.filter((b) =>
    b.participants.some((p) => p.user_id === userId),
  );

  let completedSessions = 0;
  let totalSecondsPlayed = 0;
  let completionSum = 0;
  let totalActions = 0;
  let totalReps = 0;
  let totalPhotos = 0;
  let totalTimerSeconds = 0;
  let mvpWins = 0;

  const unitTotals = new Map<string, number>();
  let bestCounterSet: GlobalUserStats['bestCounterSet'] = null;
  let bestTimerHold: GlobalUserStats['bestTimerHold'] = null;

  const friendMap = new Map<
    string,
    {
      friend: Profile;
      sessionsTogether: number;
      completionSum: number;
      myPointsTotal: number;
      friendPointsTotal: number;
      myRepsTotal: number;
      friendRepsTotal: number;
      lastPlayedAt: string;
    }
  >();

  for (const bundle of myBundles) {
    const standings = computeStandings(bundle);
    if (bundle.session.status === 'completed') {
      completedSessions += 1;
      const leader = standings.participants[0];
      if (leader && leader.userId === userId && leader.points > 0 && bundle.participants.length >= 2) {
        mvpWins += 1;
      }
    }
    totalSecondsPlayed += getSessionElapsedSeconds(bundle.session);
    completionSum += standings.overallCompletionPct;

    const challengeById = new Map(bundle.challenges.map((c) => [c.id, c]));
    const myLogs = getActiveLogs(bundle.logs).filter((l) => l.user_id === userId);
    totalActions += myLogs.length;

    for (const log of myLogs) {
      if (log.photo_path || log.photo_url) totalPhotos += 1;
      const ch = challengeById.get(log.challenge_id);
      if (!ch) continue;
      const val = Math.max(0, Number(log.delta_value));
      if (ch.type === 'counter') {
        totalReps += val;
        const unitKey = (ch.unit || ch.title).toLowerCase().trim();
        unitTotals.set(unitKey, (unitTotals.get(unitKey) || 0) + val);
        if (!bestCounterSet || val > bestCounterSet.value) {
          bestCounterSet = {
            value: val,
            unit: ch.unit || 'reps',
            challengeTitle: ch.title,
            sessionTitle: bundle.session.title,
          };
        }
      } else if (ch.type === 'timer') {
        totalTimerSeconds += val;
        if (!bestTimerHold || val > bestTimerHold.seconds) {
          bestTimerHold = {
            seconds: val,
            challengeTitle: ch.title,
            sessionTitle: bundle.session.title,
          };
        }
      }
    }

    const myStanding = standings.participants.find((p) => p.userId === userId);
    for (const other of standings.participants) {
      if (other.userId === userId) continue;
      const prev = friendMap.get(other.userId);
      const playedAt = bundle.session.started_at || bundle.session.created_at;
      if (!prev) {
        friendMap.set(other.userId, {
          friend: other.profile,
          sessionsTogether: 1,
          completionSum: standings.overallCompletionPct,
          myPointsTotal: myStanding?.points || 0,
          friendPointsTotal: other.points,
          myRepsTotal: myStanding?.repsTotal || 0,
          friendRepsTotal: other.repsTotal,
          lastPlayedAt: playedAt,
        });
      } else {
        prev.sessionsTogether += 1;
        prev.completionSum += standings.overallCompletionPct;
        prev.myPointsTotal += myStanding?.points || 0;
        prev.friendPointsTotal += other.points;
        prev.myRepsTotal += myStanding?.repsTotal || 0;
        prev.friendRepsTotal += other.repsTotal;
        if (new Date(playedAt).getTime() > new Date(prev.lastPlayedAt).getTime()) {
          prev.lastPlayedAt = playedAt;
        }
      }
    }
  }

  const totalsByUnit = Array.from(unitTotals.entries())
    .map(([unit, total]) => ({ unit, total: Math.round(total) }))
    .sort((a, b) => b.total - a.total);

  const totalsByExercise = computeExerciseTotals(userId, myBundles);

  const friendStats: FriendStatsSummary[] = Array.from(friendMap.values())
    .map((f) => ({
      friend: f.friend,
      sessionsTogether: f.sessionsTogether,
      avgCompletionTogether: Math.round(f.completionSum / f.sessionsTogether),
      myPointsTotal: f.myPointsTotal,
      friendPointsTotal: f.friendPointsTotal,
      myRepsTotal: Math.round(f.myRepsTotal),
      friendRepsTotal: Math.round(f.friendRepsTotal),
      lastPlayedAt: f.lastPlayedAt,
    }))
    .sort((a, b) => b.sessionsTogether - a.sessionsTogether);

  return {
    totalSessions: myBundles.length,
    completedSessions,
    totalHoursPlayed: Math.round((totalSecondsPlayed / 3600) * 10) / 10,
    avgCompletionPct: myBundles.length > 0 ? Math.round(completionSum / myBundles.length) : 0,
    totalActions,
    totalReps: Math.round(totalReps),
    totalPhotos,
    totalTimerSeconds,
    mvpWins,
    totalsByUnit,
    totalsByExercise,
    bestCounterSet,
    bestTimerHold,
    friendStats,
  };
}
