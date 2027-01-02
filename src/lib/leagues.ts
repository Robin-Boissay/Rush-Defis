import type {
  FriendsLeagueData,
  LeagueMemberRow,
  LeagueMetric,
  LeaguePeriod,
  Profile,
  Session,
  SessionBundle,
} from '../types';
import {
  computeExerciseTotals,
  computeStandings,
  getActiveLogs,
  getSessionElapsedSeconds,
} from './stats';

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

const FRENCH_MONTHS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
] as const;

/**
 * Retourne le timestamp UTC (ms) du lundi 00:00:00.000Z de la semaine ISO (lun-dim) contenant `date`.
 */
function getIsoWeekStartMs(date: Date): number {
  const day = date.getUTCDay(); // 0 = dim, 1 = lun, ..., 6 = sam
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday);
}

/**
 * Libellé lisible de la période de ligue en français (ex. "Janvier 2027" ou "Tout temps").
 */
export function getLeaguePeriodLabel(period: LeaguePeriod, now: Date = new Date()): string {
  if (period === 'all_time') {
    return 'Tout temps';
  }
  const monthName = FRENCH_MONTHS[now.getUTCMonth()] ?? 'Janvier';
  return `${monthName} ${now.getUTCFullYear()}`;
}

/**
 * Vérifie si une session appartient à la période demandée (basée sur `started_at || created_at`).
 */
function isSessionInLeaguePeriod(session: Session, period: LeaguePeriod, now: Date): boolean {
  if (period === 'all_time') return true;
  const rawDate = session.started_at || session.created_at;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return false;
  return (
    parsed.getUTCFullYear() === now.getUTCFullYear() &&
    parsed.getUTCMonth() === now.getUTCMonth()
  );
}

/**
 * Calcule le nombre de semaines ISO consécutives (lun-dim) avec au moins une session,
 * en ancrant la série sur la semaine en cours ou, à défaut, sur la semaine précédente
 * (période de grâce lorsque la semaine en cours vient de démarrer).
 */
export function computeActiveWeekStreak(dates: string[], now: Date = new Date()): number {
  if (dates.length === 0) return 0;

  const currentWeekStart = getIsoWeekStartMs(now);
  const prevWeekStart = currentWeekStart - MS_PER_WEEK;
  const weekStarts = new Set<number>();

  for (const raw of dates) {
    if (!raw) continue;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) continue;
    const weekStart = getIsoWeekStartMs(parsed);
    if (weekStart <= currentWeekStart) {
      weekStarts.add(weekStart);
    }
  }

  let cursor: number;
  if (weekStarts.has(currentWeekStart)) {
    cursor = currentWeekStart;
  } else if (weekStarts.has(prevWeekStart)) {
    cursor = prevWeekStart;
  } else {
    return 0;
  }

  let streak = 0;
  while (weekStarts.has(cursor)) {
    streak += 1;
    cursor -= MS_PER_WEEK;
  }

  return streak;
}

function getMetricValue(row: LeagueMemberRow, metric: LeagueMetric): number {
  switch (metric) {
    case 'hours':
      return row.totalHoursPlayed;
    case 'reps':
      return row.totalReps;
    case 'sessions':
      return row.totalSessions;
    case 'streak':
      return row.activeWeekStreak;
  }
}

/**
 * Trie de façon déterministe les membres de la ligue par métrique décroissante
 * avec départage propre sur les autres indicateurs puis sur le pseudo / identifiant.
 */
export function sortLeagueMembers(
  members: LeagueMemberRow[],
  metric: LeagueMetric,
): LeagueMemberRow[] {
  return [...members].sort((a, b) => {
    const primaryDiff = getMetricValue(b, metric) - getMetricValue(a, metric);
    if (primaryDiff !== 0) return primaryDiff;

    if (b.totalSessions !== a.totalSessions) {
      return b.totalSessions - a.totalSessions;
    }
    if (b.totalHoursPlayed !== a.totalHoursPlayed) {
      return b.totalHoursPlayed - a.totalHoursPlayed;
    }
    if (b.totalReps !== a.totalReps) {
      return b.totalReps - a.totalReps;
    }
    if (b.mvpWinsCount !== a.mvpWinsCount) {
      return b.mvpWinsCount - a.mvpWinsCount;
    }
    if (b.totalActions !== a.totalActions) {
      return b.totalActions - a.totalActions;
    }

    const nameCmp = a.profile.display_name.localeCompare(b.profile.display_name, 'fr', {
      sensitivity: 'base',
    });
    if (nameCmp !== 0) return nameCmp;

    return a.profile.id.localeCompare(b.profile.id);
  });
}

export interface ComputeFriendsLeagueParams {
  viewerUserId: string;
  profiles: Profile[];
  bundles: SessionBundle[];
  period: LeaguePeriod;
  now?: Date;
}

/**
 * Calcule le classement complet de la ligue (soi + amis acceptés) pour la période demandée.
 * - Filtre les sessions de la période (`month` = mois civil courant basé sur `started_at || created_at`, `all_time` = toutes).
 * - Ignore strictement les logs soft-deleted (`deleted_at !== null`).
 * - Calcule la série hebdomadaire active (`activeWeekStreak`) sur l'ensemble des sessions du joueur
 *   afin de préserver la continuité des semaines ISO à cheval sur deux mois.
 */
export function computeFriendsLeague({
  viewerUserId,
  profiles,
  bundles,
  period,
  now = new Date(),
}: ComputeFriendsLeagueParams): FriendsLeagueData {
  const uniqueProfiles: Profile[] = [];
  const seenProfileIds = new Set<string>();
  for (const profile of profiles) {
    if (!seenProfileIds.has(profile.id)) {
      seenProfileIds.add(profile.id);
      uniqueProfiles.push(profile);
    }
  }

  const nowMs = now.getTime();
  const standingsCache = new Map<string, ReturnType<typeof computeStandings>>();
  const getBundleStandings = (bundle: SessionBundle) => {
    const cached = standingsCache.get(bundle.session.id);
    if (cached) return cached;
    const computed = computeStandings(bundle);
    standingsCache.set(bundle.session.id, computed);
    return computed;
  };

  const rows: LeagueMemberRow[] = uniqueProfiles.map((profile) => {
    const userId = profile.id;
    const memberAllBundles = bundles.filter(
      (b) => b.session.host_id === userId || b.participants.some((p) => p.user_id === userId),
    );
    const periodBundles = memberAllBundles.filter((b) =>
      isSessionInLeaguePeriod(b.session, period, now),
    );

    let completedSessions = 0;
    let totalSecondsPlayed = 0;
    let totalReps = 0;
    let totalActions = 0;
    let mvpWinsCount = 0;

    for (const bundle of periodBundles) {
      if (bundle.session.status === 'completed') {
        completedSessions += 1;
        if (bundle.participants.length >= 2) {
          const standings = getBundleStandings(bundle);
          const leader = standings.participants[0];
          if (leader && leader.userId === userId && leader.points > 0) {
            mvpWinsCount += 1;
          }
        }
      }

      totalSecondsPlayed += Math.max(0, getSessionElapsedSeconds(bundle.session, nowMs));

      const challengeById = new Map(bundle.challenges.map((c) => [c.id, c]));
      const activeUserLogs = getActiveLogs(bundle.logs).filter((l) => l.user_id === userId);
      totalActions += activeUserLogs.length;

      for (const log of activeUserLogs) {
        const challenge = challengeById.get(log.challenge_id);
        if (!challenge || challenge.type !== 'counter') continue;
        const val = Math.max(0, Number(log.delta_value));
        if (Number.isFinite(val) && val > 0) {
          totalReps += val;
        }
      }
    }

    const exerciseTotals = computeExerciseTotals(userId, periodBundles);
    const topExerciseLabel = exerciseTotals[0]?.label ?? null;

    const allSessionDates = memberAllBundles.map(
      (b) => b.session.started_at || b.session.created_at,
    );
    const activeWeekStreak = computeActiveWeekStreak(allSessionDates, now);

    return {
      profile,
      isSelf: userId === viewerUserId,
      totalSessions: periodBundles.length,
      completedSessions,
      totalHoursPlayed: Math.round((totalSecondsPlayed / 3600) * 10) / 10,
      totalReps: Math.round(totalReps),
      totalActions,
      activeWeekStreak,
      mvpWinsCount,
      topExerciseLabel,
    };
  });

  return {
    period,
    periodLabel: getLeaguePeriodLabel(period, now),
    generatedAt: now.toISOString(),
    members: sortLeagueMembers(rows, 'hours'),
  };
}
