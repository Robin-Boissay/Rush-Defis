import type { Challenge, SessionBundle } from '../types';
import { buildCustomExerciseKey, resolveCanonicalExercise } from './exercises';
import { computeGlobalStats, computeStandings, getActiveLogs } from './stats';

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'diamond';

export interface CareerAchievement {
  id: string;
  title: string;
  description: string;
  tier: AchievementTier;
  current: number;
  target: number;
  progressPct: number;
  unlocked: boolean;
  progressLabel: string;
}

export interface ExercisePersonalRecord {
  key: string;
  label: string;
  kind: 'counter' | 'timer';
  bestValue: number;
  unit: string;
  sessionTitle: string;
  achievedAt: string;
}

export interface CategoryBreakdownItem {
  category: Challenge['category'];
  label: string;
  actions: number;
  pct: number;
}

const CATEGORY_LABELS: Record<Challenge['category'], string> = {
  sport: 'Sport',
  gaming: 'Gaming',
  fun: 'Fun / Photo',
  other: 'Autre',
};

function makeAchievement(params: {
  id: string;
  title: string;
  description: string;
  tier: AchievementTier;
  current: number;
  target: number;
  unitLabel?: string;
}): CareerAchievement {
  const safeCurrent = Math.max(0, Math.round(params.current));
  const progressPct = Math.min(100, Math.round((safeCurrent / Math.max(1, params.target)) * 100));
  const unlocked = safeCurrent >= params.target;
  const suffix = params.unitLabel ? ` ${params.unitLabel}` : '';
  return {
    id: params.id,
    title: params.title,
    description: params.description,
    tier: params.tier,
    current: safeCurrent,
    target: params.target,
    progressPct,
    unlocked,
    progressLabel: `${Math.min(safeCurrent, params.target).toLocaleString('fr-FR')} / ${params.target.toLocaleString('fr-FR')}${suffix}`,
  };
}

export function computeCareerAchievements(
  userId: string,
  bundles: SessionBundle[],
): CareerAchievement[] {
  const myBundles = bundles.filter((b) => b.participants.some((p) => p.user_id === userId));
  const global = computeGlobalStats(userId, myBundles);

  const totalReps = global.totalsByUnit.reduce((acc, u) => acc + u.total, 0);
  const timerMinutes = Math.floor(global.totalTimerSeconds / 60);
  const groupSessionsCount = myBundles.filter((b) => b.participants.length >= 2).length;

  let perfectSessionsCount = 0;
  let mvpWinsCount = 0;

  for (const b of myBundles) {
    const standings = computeStandings(b);
    if (standings.overallCompletionPct >= 100 && standings.totalChallengeInstances > 0) {
      perfectSessionsCount += 1;
    }
    const leader = standings.participants[0];
    if (leader && leader.userId === userId && leader.points > 0 && b.participants.length >= 2) {
      mvpWinsCount += 1;
    }
  }

  return [
    makeAchievement({
      id: 'first-rush',
      title: 'Premier Rush',
      description: 'Participer à ta première session RushDéfis',
      tier: 'bronze',
      current: global.totalSessions,
      target: 1,
      unitLabel: 'session',
    }),
    makeAchievement({
      id: 'squad-spirit',
      title: 'Esprit d’équipe',
      description: 'Jouer 3 sessions avec au moins un ami',
      tier: 'bronze',
      current: groupSessionsCount,
      target: 3,
      unitLabel: 'sessions',
    }),
    makeAchievement({
      id: 'centurion',
      title: 'Centurion',
      description: 'Cumuler 500 répétitions au total',
      tier: 'bronze',
      current: totalReps,
      target: 500,
      unitLabel: 'reps',
    }),
    makeAchievement({
      id: 'paparazzi',
      title: 'Paparazzi',
      description: 'Poster 5 photos souvenirs en session',
      tier: 'bronze',
      current: global.totalPhotos,
      target: 5,
      unitLabel: 'photos',
    }),
    makeAchievement({
      id: 'regular',
      title: 'Habitué des défis',
      description: 'Participer à 5 sessions au total',
      tier: 'silver',
      current: global.totalSessions,
      target: 5,
      unitLabel: 'sessions',
    }),
    makeAchievement({
      id: 'concrete-wall',
      title: 'Mur de béton',
      description: 'Cumuler 30 minutes de gainage / chaise',
      tier: 'silver',
      current: timerMinutes,
      target: 30,
      unitLabel: 'min',
    }),
    makeAchievement({
      id: 'marathoner',
      title: 'Marathonien',
      description: 'Cumuler 15 heures de rush au compteur',
      tier: 'gold',
      current: Math.floor(global.totalHoursPlayed),
      target: 15,
      unitLabel: 'h',
    }),
    makeAchievement({
      id: 'war-machine',
      title: 'Machine de guerre',
      description: 'Atteindre 2 500 répétitions cumulées',
      tier: 'gold',
      current: totalReps,
      target: 2500,
      unitLabel: 'reps',
    }),
    makeAchievement({
      id: 'perfectionist',
      title: 'Perfectionniste',
      description: 'Compléter une session à 100 %',
      tier: 'gold',
      current: perfectSessionsCount,
      target: 1,
      unitLabel: 'session',
    }),
    makeAchievement({
      id: 'podium-king',
      title: 'Roi du podium',
      description: 'Finir MVP (#1) sur 3 sessions multijoueurs',
      tier: 'diamond',
      current: mvpWinsCount,
      target: 3,
      unitLabel: 'MVP',
    }),
  ];
}

export function computePersonalRecordsByExercise(
  userId: string,
  bundles: SessionBundle[],
): ExercisePersonalRecord[] {
  const bestByKey = new Map<string, ExercisePersonalRecord>();

  for (const bundle of bundles) {
    const chMap = new Map(bundle.challenges.map((c) => [c.id, c]));
    const myLogs = getActiveLogs(bundle.logs).filter((l) => l.user_id === userId);

    for (const log of myLogs) {
      const ch = chMap.get(log.challenge_id);
      if (!ch || (ch.type !== 'counter' && ch.type !== 'timer')) continue;

      const value = Math.max(0, Number(log.delta_value));
      if (value <= 0) continue;

      const canonical = resolveCanonicalExercise({
        exercise_id: ch.exercise_id,
        title: ch.title,
        unit: ch.unit,
        category: ch.category,
        type: ch.type,
      });

      const rawKey = canonical
        ? `${ch.type}:${canonical.id}`
        : buildCustomExerciseKey(
            ch.type,
            ch.type === 'timer' ? ch.title : ch.unit || ch.title,
          );
      const label = canonical
        ? canonical.name
        : ch.type === 'timer'
          ? ch.title
          : ch.unit || ch.title;

      const prev = bestByKey.get(rawKey);
      if (!prev || value > prev.bestValue) {
        bestByKey.set(rawKey, {
          key: rawKey,
          label,
          kind: ch.type,
          bestValue: value,
          unit:
            ch.type === 'timer'
              ? 's'
              : canonical?.default_unit || ch.unit || 'reps',
          sessionTitle: bundle.session.title,
          achievedAt: log.created_at,
        });
      }
    }
  }

  return Array.from(bestByKey.values()).sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'counter' ? -1 : 1;
    return b.bestValue - a.bestValue;
  });
}

export function computeCategoryBreakdown(
  userId: string,
  bundles: SessionBundle[],
): CategoryBreakdownItem[] {
  const counts: Record<Challenge['category'], number> = {
    sport: 0,
    gaming: 0,
    fun: 0,
    other: 0,
  };

  for (const bundle of bundles) {
    const chMap = new Map(bundle.challenges.map((c) => [c.id, c]));
    const myLogs = getActiveLogs(bundle.logs).filter((l) => l.user_id === userId);
    for (const log of myLogs) {
      const ch = chMap.get(log.challenge_id);
      if (ch) counts[ch.category] += 1;
    }
  }

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const categories: Challenge['category'][] = ['sport', 'gaming', 'fun', 'other'];

  return categories
    .map((category) => ({
      category,
      label: CATEGORY_LABELS[category],
      actions: counts[category],
      pct: total > 0 ? Math.round((counts[category] / total) * 100) : 0,
    }))
    .filter((item) => item.actions > 0)
    .sort((a, b) => b.actions - a.actions);
}
