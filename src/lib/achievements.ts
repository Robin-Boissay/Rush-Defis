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

  const totalReps = global.totalReps;
  const timerMinutes = Math.floor(global.totalTimerSeconds / 60);
  const completedBundles = myBundles.filter((b) => b.session.status === 'completed');
  const completedGroupSessionsCount = completedBundles.filter(
    (b) => b.participants.length >= 2,
  ).length;

  let perfectSessionsCount = 0;

  for (const b of completedBundles) {
    if (b.challenges.length < 3) continue;
    const standings = computeStandings(b);
    if (standings.overallCompletionPct >= 100 && standings.totalChallengeInstances > 0) {
      perfectSessionsCount += 1;
    }
  }

  return [
    // --- BRONZE ---
    makeAchievement({
      id: 'veteran-5',
      title: 'Habitué du Rush',
      description: 'Terminer 5 sessions RushDéfis',
      tier: 'bronze',
      current: global.completedSessions,
      target: 5,
      unitLabel: 'sessions',
    }),
    makeAchievement({
      id: 'reps-2500',
      title: 'Bras d’acier',
      description: 'Cumuler 2 500 répétitions au total',
      tier: 'bronze',
      current: totalReps,
      target: 2500,
      unitLabel: 'reps',
    }),
    makeAchievement({
      id: 'photos-15',
      title: 'Reporter du groupe',
      description: 'Poster 15 photos souvenirs en session',
      tier: 'bronze',
      current: global.totalPhotos,
      target: 15,
      unitLabel: 'photos',
    }),

    // --- ARGENT ---
    makeAchievement({
      id: 'squad-10',
      title: 'Esprit de meute',
      description: 'Terminer 10 sessions avec au moins un ami',
      tier: 'silver',
      current: completedGroupSessionsCount,
      target: 10,
      unitLabel: 'sessions',
    }),
    makeAchievement({
      id: 'timer-120',
      title: 'Mur de béton',
      description: 'Cumuler 2 heures (120 min) d’effort au chrono',
      tier: 'silver',
      current: timerMinutes,
      target: 120,
      unitLabel: 'min',
    }),
    makeAchievement({
      id: 'hours-30',
      title: 'Endurant',
      description: 'Cumuler 30 heures de rush au compteur',
      tier: 'silver',
      current: Math.floor(global.totalHoursPlayed),
      target: 30,
      unitLabel: 'h',
    }),

    // --- OR ---
    makeAchievement({
      id: 'reps-10000',
      title: 'Machine de guerre',
      description: 'Cumuler 10 000 répétitions au total',
      tier: 'gold',
      current: totalReps,
      target: 10000,
      unitLabel: 'reps',
    }),
    makeAchievement({
      id: 'perfect-5',
      title: 'Perfectionniste',
      description: 'Boucler 5 sessions terminées à 100 % (min. 3 défis)',
      tier: 'gold',
      current: perfectSessionsCount,
      target: 5,
      unitLabel: 'sessions',
    }),
    makeAchievement({
      id: 'mvp-10',
      title: 'Roi du podium',
      description: 'Finir MVP (#1) sur 10 sessions multijoueurs terminées',
      tier: 'gold',
      current: global.mvpWins,
      target: 10,
      unitLabel: 'MVP',
    }),

    // --- DIAMANT ---
    makeAchievement({
      id: 'hours-100',
      title: 'Légende du Rush',
      description: 'Cumuler 100 heures de rush au compteur',
      tier: 'diamond',
      current: Math.floor(global.totalHoursPlayed),
      target: 100,
      unitLabel: 'h',
    }),
    makeAchievement({
      id: 'reps-25000',
      title: 'Titan absolu',
      description: 'Cumuler 25 000 répétitions au total',
      tier: 'diamond',
      current: totalReps,
      target: 25000,
      unitLabel: 'reps',
    }),
    makeAchievement({
      id: 'mvp-25',
      title: 'Indétrônable',
      description: 'Finir MVP (#1) sur 25 sessions multijoueurs terminées',
      tier: 'diamond',
      current: global.mvpWins,
      target: 25,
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
