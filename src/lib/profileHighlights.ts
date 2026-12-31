import type {
  FeaturedHighlight,
  FeaturedHighlightKind,
  FriendAggregatedStats,
  FriendHeadToHeadSummary,
  FriendProfileAchievement,
  SessionBundle,
  SharedSessionSummary,
} from '../types';
import type { AchievementTier, CareerAchievement } from './achievements';
import { formatHumanDuration } from './format';
import { computeGlobalStats, computeStandings } from './stats';

export const MAX_FEATURED_HIGHLIGHTS = 3;

export type HighlightStatId =
  | 'total_sessions'
  | 'total_hours'
  | 'total_reps'
  | 'total_timer'
  | 'total_photos'
  | 'mvp_wins'
  | 'avg_completion'
  | 'perfect_sessions'
  | 'total_actions'
  | 'top_exercise';

export type HighlightIconName =
  | 'trophy'
  | 'clock'
  | 'flame'
  | 'timer'
  | 'camera'
  | 'crown'
  | 'target'
  | 'sparkles'
  | 'zap'
  | 'dumbbell'
  | 'medal';

export interface HighlightStatMeta {
  id: HighlightStatId;
  label: string;
  description: string;
  icon: HighlightIconName;
}

export const HIGHLIGHT_STAT_CATALOG: readonly HighlightStatMeta[] = [
  {
    id: 'total_sessions',
    label: 'Sessions jouées',
    description: 'Nombre total de sessions RushDéfis',
    icon: 'trophy',
  },
  {
    id: 'total_hours',
    label: 'Heures de rush',
    description: 'Temps cumulé en session',
    icon: 'clock',
  },
  {
    id: 'total_reps',
    label: 'Répétitions totales',
    description: 'Cumul de tous tes défis compteur',
    icon: 'flame',
  },
  {
    id: 'total_timer',
    label: 'Gainage & chrono',
    description: 'Temps cumulé sur les défis chrono',
    icon: 'timer',
  },
  {
    id: 'total_photos',
    label: 'Photos souvenirs',
    description: 'Photos partagées pendant les sessions',
    icon: 'camera',
  },
  {
    id: 'mvp_wins',
    label: 'Titres MVP',
    description: 'Premières places en session multijoueur',
    icon: 'crown',
  },
  {
    id: 'avg_completion',
    label: 'Complétion moyenne',
    description: 'Taux moyen de réussite des sessions',
    icon: 'target',
  },
  {
    id: 'perfect_sessions',
    label: 'Sessions 100 %',
    description: 'Sessions complétées à 100 %',
    icon: 'sparkles',
  },
  {
    id: 'total_actions',
    label: 'Actions validées',
    description: 'Total de progressions enregistrées',
    icon: 'zap',
  },
  {
    id: 'top_exercise',
    label: 'Exercice favori',
    description: 'Exercice avec ton plus gros cumul',
    icon: 'dumbbell',
  },
] as const;

export const VALID_ACHIEVEMENT_IDS: ReadonlySet<string> = new Set([
  'veteran-5',
  'reps-2500',
  'photos-15',
  'squad-10',
  'timer-120',
  'hours-30',
  'reps-10000',
  'perfect-5',
  'mvp-10',
  'hours-100',
  'reps-25000',
  'mvp-25',
]);

const VALID_STAT_IDS: ReadonlySet<string> = new Set(HIGHLIGHT_STAT_CATALOG.map((item) => item.id));

const TIER_LABELS: Record<AchievementTier, string> = {
  bronze: 'Bronze',
  silver: 'Argent',
  gold: 'Or',
  diamond: 'Diamant',
};

const TIER_RANK: Record<AchievementTier, number> = {
  diamond: 4,
  gold: 3,
  silver: 2,
  bronze: 1,
};

export interface ResolvedFeaturedHighlight {
  kind: FeaturedHighlightKind;
  id: string;
  title: string;
  value: string;
  subtitle: string;
  badgeLabel: string;
  icon: HighlightIconName;
  tier?: AchievementTier;
  unlocked?: boolean;
  progressPct?: number;
}

export interface HighlightPickerOption extends ResolvedFeaturedHighlight {
  description: string;
}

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

/**
 * Calcule les 12 trophées de carrière à partir des stats agrégées d'un joueur.
 * Garantit une parité stricte entre Mode Démo (bundles complets) et Supabase (RPC sécurisée).
 */
export function computeAchievementsFromAggregatedStats(
  stats: FriendAggregatedStats,
): CareerAchievement[] {
  const timerMinutes = Math.floor(stats.totalTimerSeconds / 60);

  return [
    // --- BRONZE ---
    makeAchievement({
      id: 'veteran-5',
      title: 'Habitué du Rush',
      description: 'Terminer 5 sessions RushDéfis',
      tier: 'bronze',
      current: stats.completedSessions,
      target: 5,
      unitLabel: 'sessions',
    }),
    makeAchievement({
      id: 'reps-2500',
      title: 'Bras d’acier',
      description: 'Cumuler 2 500 répétitions au total',
      tier: 'bronze',
      current: stats.totalReps,
      target: 2500,
      unitLabel: 'reps',
    }),
    makeAchievement({
      id: 'photos-15',
      title: 'Reporter du groupe',
      description: 'Poster 15 photos souvenirs en session',
      tier: 'bronze',
      current: stats.totalPhotos,
      target: 15,
      unitLabel: 'photos',
    }),

    // --- ARGENT ---
    makeAchievement({
      id: 'squad-10',
      title: 'Esprit de meute',
      description: 'Terminer 10 sessions avec au moins un ami',
      tier: 'silver',
      current: stats.groupSessionsCount,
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
      current: Math.floor(stats.totalHoursPlayed),
      target: 30,
      unitLabel: 'h',
    }),

    // --- OR ---
    makeAchievement({
      id: 'reps-10000',
      title: 'Machine de guerre',
      description: 'Cumuler 10 000 répétitions au total',
      tier: 'gold',
      current: stats.totalReps,
      target: 10000,
      unitLabel: 'reps',
    }),
    makeAchievement({
      id: 'perfect-5',
      title: 'Perfectionniste',
      description: 'Boucler 5 sessions terminées à 100 % (min. 3 défis)',
      tier: 'gold',
      current: stats.perfectSessionsCount,
      target: 5,
      unitLabel: 'sessions',
    }),
    makeAchievement({
      id: 'mvp-10',
      title: 'Roi du podium',
      description: 'Finir MVP (#1) sur 10 sessions multijoueurs terminées',
      tier: 'gold',
      current: stats.mvpWinsCount,
      target: 10,
      unitLabel: 'MVP',
    }),

    // --- DIAMANT ---
    makeAchievement({
      id: 'hours-100',
      title: 'Légende du Rush',
      description: 'Cumuler 100 heures de rush au compteur',
      tier: 'diamond',
      current: Math.floor(stats.totalHoursPlayed),
      target: 100,
      unitLabel: 'h',
    }),
    makeAchievement({
      id: 'reps-25000',
      title: 'Titan absolu',
      description: 'Cumuler 25 000 répétitions au total',
      tier: 'diamond',
      current: stats.totalReps,
      target: 25000,
      unitLabel: 'reps',
    }),
    makeAchievement({
      id: 'mvp-25',
      title: 'Indétrônable',
      description: 'Finir MVP (#1) sur 25 sessions multijoueurs terminées',
      tier: 'diamond',
      current: stats.mvpWinsCount,
      target: 25,
      unitLabel: 'MVP',
    }),
  ];
}

/**
 * Calcule les stats agrégées d'un joueur à partir de ses SessionBundle.
 * Ignore strictement les logs soft-deleted via computeGlobalStats / computeStandings.
 */
export function computeFriendAggregatedStats(
  userId: string,
  bundles: SessionBundle[],
): FriendAggregatedStats {
  const userBundles = bundles.filter((b) => b.participants.some((p) => p.user_id === userId));
  const global = computeGlobalStats(userId, userBundles);
  const completedBundles = userBundles.filter((b) => b.session.status === 'completed');
  const groupSessionsCount = completedBundles.filter((b) => b.participants.length >= 2).length;

  let perfectSessionsCount = 0;
  for (const bundle of completedBundles) {
    if (bundle.challenges.length < 3) continue;
    const standings = computeStandings(bundle);
    if (standings.overallCompletionPct >= 100 && standings.totalChallengeInstances > 0) {
      perfectSessionsCount += 1;
    }
  }

  const totalsByExercise = global.totalsByExercise.map((ex) => ({
    key: ex.key,
    exerciseId: ex.exerciseId,
    label: ex.label,
    kind: ex.kind,
    unit: ex.unit,
    total: ex.total,
  }));

  const canonicalCounterUnits = totalsByExercise
    .filter((ex) => ex.kind === 'counter')
    .map((ex) => ({ unit: ex.label, total: ex.total }));

  return {
    totalSessions: global.totalSessions,
    completedSessions: global.completedSessions,
    groupSessionsCount,
    totalHoursPlayed: global.totalHoursPlayed,
    avgCompletionPct: global.avgCompletionPct,
    totalActions: global.totalActions,
    totalReps: global.totalReps,
    totalPhotos: global.totalPhotos,
    totalTimerSeconds: Math.round(global.totalTimerSeconds),
    perfectSessionsCount,
    mvpWinsCount: global.mvpWins,
    totalsByUnit: canonicalCounterUnits.length > 0 ? canonicalCounterUnits : global.totalsByUnit,
    totalsByExercise,
  };
}

/**
 * Construit le bilan face-à-face et l'historique trié des sessions jouées en commun.
 */
export function buildSharedSessionsOverview(
  viewerUserId: string,
  friendUserId: string,
  sharedBundles: SessionBundle[],
): { headToHead: FriendHeadToHeadSummary; sharedSessions: SharedSessionSummary[] } {
  const sorted = [...sharedBundles].sort((a, b) => {
    const dateA = new Date(a.session.started_at || a.session.created_at).getTime();
    const dateB = new Date(b.session.started_at || b.session.created_at).getTime();
    return dateB - dateA;
  });

  let completedTogether = 0;
  let completionSum = 0;
  let viewerPointsTotal = 0;
  let friendPointsTotal = 0;
  let viewerRepsTotal = 0;
  let friendRepsTotal = 0;
  let viewerLeadCount = 0;
  let friendLeadCount = 0;
  let tiesCount = 0;
  let viewerMvpCount = 0;
  let friendMvpCount = 0;

  const sharedSessions: SharedSessionSummary[] = sorted.map((bundle) => {
    const standings = computeStandings(bundle);
    const viewerIdx = standings.participants.findIndex((p) => p.userId === viewerUserId);
    const friendIdx = standings.participants.findIndex((p) => p.userId === friendUserId);
    const viewerStanding = viewerIdx >= 0 ? standings.participants[viewerIdx] : undefined;
    const friendStanding = friendIdx >= 0 ? standings.participants[friendIdx] : undefined;

    const viewerPoints = viewerStanding?.points ?? 0;
    const friendPoints = friendStanding?.points ?? 0;
    const viewerReps = Math.round(viewerStanding?.repsTotal ?? 0);
    const friendReps = Math.round(friendStanding?.repsTotal ?? 0);

    const leader = standings.participants[0];
    const mvpUserId =
      leader && leader.points > 0 && standings.participants.length >= 2 ? leader.userId : null;

    if (bundle.session.status === 'completed') completedTogether += 1;
    completionSum += standings.overallCompletionPct;
    viewerPointsTotal += viewerPoints;
    friendPointsTotal += friendPoints;
    viewerRepsTotal += viewerReps;
    friendRepsTotal += friendReps;

    if (viewerPoints > friendPoints) {
      viewerLeadCount += 1;
    } else if (friendPoints > viewerPoints) {
      friendLeadCount += 1;
    } else if (viewerPoints > 0 || friendPoints > 0) {
      tiesCount += 1;
    }

    if (mvpUserId === viewerUserId) viewerMvpCount += 1;
    if (mvpUserId === friendUserId) friendMvpCount += 1;

    return {
      session: bundle.session,
      overallCompletionPct: standings.overallCompletionPct,
      participantCount: bundle.participants.length,
      viewerPoints,
      friendPoints,
      viewerReps,
      friendReps,
      viewerRank: viewerIdx >= 0 ? viewerIdx + 1 : null,
      friendRank: friendIdx >= 0 ? friendIdx + 1 : null,
      mvpUserId,
      playedAt: bundle.session.started_at || bundle.session.created_at,
    };
  });

  const sessionsTogether = sharedSessions.length;

  return {
    headToHead: {
      sessionsTogether,
      completedTogether,
      avgCompletionTogether:
        sessionsTogether > 0 ? Math.round(completionSum / sessionsTogether) : 0,
      viewerPointsTotal,
      friendPointsTotal,
      viewerRepsTotal,
      friendRepsTotal,
      viewerLeadCount,
      friendLeadCount,
      tiesCount,
      viewerMvpCount,
      friendMvpCount,
      lastPlayedAt: sharedSessions[0]?.playedAt ?? null,
    },
    sharedSessions,
  };
}

export function isSameHighlight(a: FeaturedHighlight, b: FeaturedHighlight): boolean {
  return a.kind === b.kind && a.id === b.id;
}

export function areHighlightListsEqual(
  a: FeaturedHighlight[],
  b: FeaturedHighlight[],
): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => isSameHighlight(item, b[idx]));
}

/**
 * Normalise une liste de highlights : valide les clés, dédoublonne, préserve l'ordre et limite à 3 éléments max.
 */
export function sanitizeFeaturedHighlights(input: unknown): FeaturedHighlight[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: FeaturedHighlight[] = [];

  for (const raw of input) {
    if (typeof raw !== 'object' || raw === null) continue;
    const candidate = raw as { kind?: unknown; id?: unknown };
    if (candidate.kind !== 'stat' && candidate.kind !== 'achievement') continue;
    if (typeof candidate.id !== 'string') continue;

    const id = candidate.id.trim();
    if (!id) continue;
    if (candidate.kind === 'stat' && !VALID_STAT_IDS.has(id)) continue;
    if (candidate.kind === 'achievement' && !VALID_ACHIEVEMENT_IDS.has(id)) continue;

    const key = `${candidate.kind}:${id}`;
    if (seen.has(key)) continue;
    seen.add(key);

    result.push({ kind: candidate.kind, id });
    if (result.length >= MAX_FEATURED_HIGHLIGHTS) break;
  }

  return result;
}

export function reorderFeaturedHighlights(
  highlights: FeaturedHighlight[],
  fromIndex: number,
  toIndex: number,
): FeaturedHighlight[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= highlights.length ||
    toIndex >= highlights.length ||
    fromIndex === toIndex
  ) {
    return [...highlights];
  }
  const next = [...highlights];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function toggleFeaturedHighlight(
  highlights: FeaturedHighlight[],
  item: FeaturedHighlight,
): FeaturedHighlight[] {
  const sanitized = sanitizeFeaturedHighlights(highlights);
  const existsIdx = sanitized.findIndex((h) => isSameHighlight(h, item));
  if (existsIdx >= 0) {
    return sanitized.filter((_, idx) => idx !== existsIdx);
  }
  if (sanitized.length >= MAX_FEATURED_HIGHLIGHTS) {
    return sanitized;
  }
  return sanitizeFeaturedHighlights([...sanitized, item]);
}

/**
 * Sélection par défaut intelligente (3 éléments max) si le joueur n'a pas encore personnalisé sa vitrine.
 */
export function getDefaultFeaturedHighlights(
  stats: FriendAggregatedStats,
  achievements: FriendProfileAchievement[],
): FeaturedHighlight[] {
  const picks: FeaturedHighlight[] = [];

  // 1. Meilleur trophée débloqué (priorité au rang le plus élevé : Diamant > Or > Argent > Bronze)
  const bestUnlocked = [...achievements]
    .filter((a) => a.unlocked)
    .sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier] || b.target - a.target)[0];

  if (bestUnlocked) {
    picks.push({ kind: 'achievement', id: bestUnlocked.id });
  }

  // 2. Stats les plus parlantes selon l'activité réelle du joueur
  const candidateStats: { id: HighlightStatId; priority: boolean }[] = [
    { id: 'mvp_wins', priority: stats.mvpWinsCount > 0 },
    { id: 'total_reps', priority: stats.totalReps > 0 },
    { id: 'total_hours', priority: stats.totalHoursPlayed > 0 },
    { id: 'avg_completion', priority: stats.totalSessions > 0 },
    { id: 'total_sessions', priority: true },
    { id: 'total_timer', priority: stats.totalTimerSeconds > 0 },
    { id: 'total_photos', priority: stats.totalPhotos > 0 },
  ];

  for (const cand of candidateStats) {
    if (picks.length >= MAX_FEATURED_HIGHLIGHTS) break;
    if (!cand.priority) continue;
    picks.push({ kind: 'stat', id: cand.id });
  }

  // 3. Complément garanti jusqu'à 3 éléments si compte tout neuf
  const fallbacks: FeaturedHighlight[] = [
    { kind: 'stat', id: 'total_sessions' },
    { kind: 'stat', id: 'total_hours' },
    { kind: 'stat', id: 'total_reps' },
  ];
  for (const fb of fallbacks) {
    if (picks.length >= MAX_FEATURED_HIGHLIGHTS) break;
    if (!picks.some((p) => isSameHighlight(p, fb))) {
      picks.push(fb);
    }
  }

  return sanitizeFeaturedHighlights(picks);
}

function formatHours(hours: number): string {
  if (hours <= 0) return '0 h';
  return `${hours.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h`;
}

function resolveStatHighlight(
  statId: HighlightStatId,
  stats: FriendAggregatedStats,
): ResolvedFeaturedHighlight {
  switch (statId) {
    case 'total_sessions':
      return {
        kind: 'stat',
        id: statId,
        title: 'Sessions jouées',
        value: stats.totalSessions.toLocaleString('fr-FR'),
        subtitle:
          stats.completedSessions > 0
            ? `${stats.completedSessions} terminée${stats.completedSessions > 1 ? 's' : ''}`
            : 'Prêt pour le rush',
        badgeLabel: 'Statistique',
        icon: 'trophy',
      };
    case 'total_hours':
      return {
        kind: 'stat',
        id: statId,
        title: 'Heures de rush',
        value: formatHours(stats.totalHoursPlayed),
        subtitle: 'Temps cumulé en session',
        badgeLabel: 'Statistique',
        icon: 'clock',
      };
    case 'total_reps': {
      const topCounter =
        stats.totalsByExercise?.find((ex) => ex.kind === 'counter') ?? null;
      const topUnit = stats.totalsByUnit[0];
      return {
        kind: 'stat',
        id: statId,
        title: 'Répétitions',
        value: stats.totalReps.toLocaleString('fr-FR'),
        subtitle: topCounter
          ? `Top : ${topCounter.total.toLocaleString('fr-FR')} ${topCounter.label}`
          : topUnit
            ? `Top : ${topUnit.total.toLocaleString('fr-FR')} ${topUnit.unit}`
            : 'Cumul tous exercices',
        badgeLabel: 'Statistique',
        icon: 'flame',
      };
    }
    case 'total_timer':
      return {
        kind: 'stat',
        id: statId,
        title: 'Gainage & chrono',
        value: formatHumanDuration(stats.totalTimerSeconds),
        subtitle: 'Tenue cumulée au chrono',
        badgeLabel: 'Statistique',
        icon: 'timer',
      };
    case 'total_photos':
      return {
        kind: 'stat',
        id: statId,
        title: 'Photos souvenirs',
        value: stats.totalPhotos.toLocaleString('fr-FR'),
        subtitle: stats.totalPhotos > 1 ? 'Moments immortalisés' : 'Moment immortalisé',
        badgeLabel: 'Statistique',
        icon: 'camera',
      };
    case 'mvp_wins':
      return {
        kind: 'stat',
        id: statId,
        title: 'Titres MVP',
        value: stats.mvpWinsCount.toLocaleString('fr-FR'),
        subtitle:
          stats.mvpWinsCount > 0 ? 'Finis #1 en groupe' : 'En chasse du podium',
        badgeLabel: 'Statistique',
        icon: 'crown',
      };
    case 'avg_completion':
      return {
        kind: 'stat',
        id: statId,
        title: 'Complétion moy.',
        value: `${stats.avgCompletionPct}%`,
        subtitle: 'Taux de réussite global',
        badgeLabel: 'Statistique',
        icon: 'target',
      };
    case 'perfect_sessions':
      return {
        kind: 'stat',
        id: statId,
        title: 'Sessions 100 %',
        value: stats.perfectSessionsCount.toLocaleString('fr-FR'),
        subtitle:
          stats.perfectSessionsCount > 0 ? 'Objectifs validés à fond' : 'Premier 100 % à venir',
        badgeLabel: 'Statistique',
        icon: 'sparkles',
      };
    case 'total_actions':
      return {
        kind: 'stat',
        id: statId,
        title: 'Actions validées',
        value: stats.totalActions.toLocaleString('fr-FR'),
        subtitle: 'Progressions loggées',
        badgeLabel: 'Statistique',
        icon: 'zap',
      };
    case 'top_exercise': {
      const topEx = stats.totalsByExercise?.[0];
      if (topEx) {
        return {
          kind: 'stat',
          id: statId,
          title: 'Exercice favori',
          value:
            topEx.kind === 'timer'
              ? formatHumanDuration(topEx.total)
              : topEx.total.toLocaleString('fr-FR'),
          subtitle: topEx.label,
          badgeLabel: 'Statistique',
          icon: 'dumbbell',
        };
      }
      const top = stats.totalsByUnit[0];
      return {
        kind: 'stat',
        id: statId,
        title: 'Exercice favori',
        value: top ? top.total.toLocaleString('fr-FR') : '—',
        subtitle: top ? top.unit : 'Aucun exercice cumulé',
        badgeLabel: 'Statistique',
        icon: 'dumbbell',
      };
    }
  }
}

export function resolveFeaturedHighlight(
  highlight: FeaturedHighlight,
  stats: FriendAggregatedStats,
  achievements: FriendProfileAchievement[],
): ResolvedFeaturedHighlight | null {
  if (highlight.kind === 'stat') {
    if (!VALID_STAT_IDS.has(highlight.id)) return null;
    return resolveStatHighlight(highlight.id as HighlightStatId, stats);
  }

  const ach = achievements.find((a) => a.id === highlight.id);
  if (!ach) return null;

  return {
    kind: 'achievement',
    id: ach.id,
    title: ach.title,
    value: ach.unlocked ? 'Débloqué' : `${ach.progressPct}%`,
    subtitle: ach.unlocked ? ach.description : ach.progressLabel,
    badgeLabel: `Trophée · ${TIER_LABELS[ach.tier]}`,
    icon: 'medal',
    tier: ach.tier,
    unlocked: ach.unlocked,
    progressPct: ach.progressPct,
  };
}

export function resolveFeaturedHighlights(
  highlights: FeaturedHighlight[] | undefined,
  stats: FriendAggregatedStats,
  achievements: FriendProfileAchievement[],
  options?: { fallbackToDefault?: boolean },
): { items: ResolvedFeaturedHighlight[]; isDefault: boolean } {
  const sanitized = sanitizeFeaturedHighlights(highlights);
  const useDefault = sanitized.length === 0 && options?.fallbackToDefault !== false;
  const source = useDefault ? getDefaultFeaturedHighlights(stats, achievements) : sanitized;

  const items = source
    .map((h) => resolveFeaturedHighlight(h, stats, achievements))
    .filter((item): item is ResolvedFeaturedHighlight => item !== null);

  return { items, isDefault: useDefault };
}

export function getHighlightPickerOptions(
  stats: FriendAggregatedStats,
  achievements: FriendProfileAchievement[],
): HighlightPickerOption[] {
  const statOptions: HighlightPickerOption[] = HIGHLIGHT_STAT_CATALOG.map((meta) => {
    const resolved = resolveStatHighlight(meta.id, stats);
    return {
      ...resolved,
      description: meta.description,
    };
  });

  const achievementOptions: HighlightPickerOption[] = [...achievements]
    .sort((a, b) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
      return TIER_RANK[b.tier] - TIER_RANK[a.tier];
    })
    .map((ach) => ({
      kind: 'achievement',
      id: ach.id,
      title: ach.title,
      value: ach.unlocked ? 'Débloqué' : `${ach.progressPct}%`,
      subtitle: ach.progressLabel,
      description: ach.description,
      badgeLabel: `Trophée · ${TIER_LABELS[ach.tier]}`,
      icon: 'medal',
      tier: ach.tier,
      unlocked: ach.unlocked,
      progressPct: ach.progressPct,
    }));

  return [...statOptions, ...achievementOptions];
}
