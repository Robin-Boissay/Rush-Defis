import type {
  Challenge,
  ExerciseDefinition,
  Profile,
  ProgressLog,
  Session,
  SessionBadge,
  SessionBundle,
  SessionMode,
  SessionParticipant,
} from '../types';
import { formatHumanDuration } from './format';
import {
  CANONICAL_EXERCISES,
  buildCustomExerciseKey,
  resolveCanonicalExercise,
} from './exercises';

export function getActiveLogs(logs: ProgressLog[]): ProgressLog[] {
  return logs.filter((l) => !l.deleted_at);
}

/** Retourne vrai uniquement si la session a été lancée et n'est pas encore clôturée. */
export function canLogProgressForSession(session: Pick<Session, 'status'>): boolean {
  return session.status === 'active' || session.status === 'paused';
}

export function getSessionElapsedSeconds(session: Session, nowMs = Date.now()): number {
  if (session.status === 'waiting') return 0;
  if (session.status === 'completed') {
    if (session.started_at && session.ended_at) {
      const running = Math.max(
        0,
        Math.floor((new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()) / 1000),
      );
      return Math.min(session.duration_seconds, session.elapsed_seconds_before_pause + running);
    }
    if (session.ended_at) {
      return Math.min(session.duration_seconds, Math.max(0, session.elapsed_seconds_before_pause));
    }
    return Math.min(session.duration_seconds, session.elapsed_seconds_before_pause || session.duration_seconds);
  }
  if (session.status === 'paused') {
    return Math.min(session.duration_seconds, session.elapsed_seconds_before_pause);
  }
  if (!session.started_at) return session.elapsed_seconds_before_pause;
  const running = Math.max(0, Math.floor((nowMs - new Date(session.started_at).getTime()) / 1000));
  return Math.min(session.duration_seconds, session.elapsed_seconds_before_pause + running);
}

export function getSessionRemainingSeconds(session: Session, nowMs = Date.now()): number {
  return Math.max(0, session.duration_seconds - getSessionElapsedSeconds(session, nowMs));
}

export function getCurrentPhotoSlot(session: Session, challenge: Challenge, nowMs = Date.now()): number {
  const intervalMin = challenge.interval_minutes || 60;
  const elapsed = getSessionElapsedSeconds(session, nowMs);
  const totalSlots = Math.max(1, Math.round(challenge.target_value));
  if (session.status === 'waiting') return 1;
  return Math.min(totalSlots, Math.floor(elapsed / (intervalMin * 60)) + 1);
}

/**
 * En mode coopératif ou équipes, un défi "Par personne" (ex: 400 pompes)
 * crée un objectif commun multiplié par le nombre de participants du groupe/équipe
 * (ex: 2 joueurs => 800 pompes partageables 600/200).
 * En mode compétitif solo, chacun garde son objectif individuel.
 */
export function isPooledPerPersonChallenge(challenge: Challenge, mode: SessionMode): boolean {
  return challenge.scope === 'individual' && mode !== 'competitive_solo';
}

export function getEffectiveChallengeTarget(
  challenge: Challenge,
  mode: SessionMode,
  groupSize: number,
): number {
  if (isPooledPerPersonChallenge(challenge, mode)) {
    return challenge.target_value * Math.max(1, groupSize);
  }
  return challenge.target_value;
}

export function getChallengeValueForTarget(
  challenge: Challenge,
  logs: ProgressLog[],
  options?: { userId?: string; teamMemberIds?: Set<string>; forceUserOnly?: boolean },
): number {
  const active = logs.filter((l) => !l.deleted_at && l.challenge_id === challenge.id);
  const filtered = options?.userId && (options.forceUserOnly || challenge.scope === 'individual')
    ? active.filter((l) => l.user_id === options.userId)
    : options?.teamMemberIds
      ? active.filter((l) => options.teamMemberIds!.has(l.user_id))
      : active;

  if (challenge.type === 'boolean') {
    const sum = filtered.reduce((acc, l) => acc + Number(l.delta_value), 0);
    return sum > 0 ? 1 : 0;
  }

  if (challenge.type === 'photo_periodic') {
    const slots = new Set(
      filtered.map((l) => (l.slot_index !== null ? `slot-${l.slot_index}` : l.id)),
    );
    return slots.size;
  }

  return Math.max(
    0,
    filtered.reduce((acc, l) => acc + Number(l.delta_value), 0),
  );
}

/** Somme de tous les logs actifs d'un défi (pour tout le groupe ou une équipe). */
export function getChallengePooledValue(
  challenge: Challenge,
  logs: ProgressLog[],
  teamMemberIds?: Set<string>,
): number {
  const active = logs.filter((l) => !l.deleted_at && l.challenge_id === challenge.id);
  const filtered = teamMemberIds ? active.filter((l) => teamMemberIds.has(l.user_id)) : active;

  if (challenge.type === 'boolean') {
    const sum = filtered.reduce((acc, l) => acc + Number(l.delta_value), 0);
    return sum > 0 ? 1 : 0;
  }

  if (challenge.type === 'photo_periodic') {
    const slots = new Set(
      filtered.map((l) => (l.slot_index !== null ? `slot-${l.slot_index}` : l.id)),
    );
    return slots.size;
  }

  return Math.max(
    0,
    filtered.reduce((acc, l) => acc + Number(l.delta_value), 0),
  );
}

/** Contribution exacte d'un joueur donné sur n'importe quel défi (collectif ou par personne). */
export function getUserContributionForChallenge(
  challenge: Challenge,
  logs: ProgressLog[],
  userId: string,
): number {
  return getChallengeValueForTarget(challenge, logs, { userId, forceUserOnly: true });
}

export function getCompletionRatio(value: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(1, Math.max(0, value / target));
}

export interface ParticipantStanding {
  userId: string;
  profile: Profile;
  teamName: string | null;
  points: number;
  completionPct: number;
  completedIndividual: number;
  totalIndividual: number;
  actionsCount: number;
  repsTotal: number;
  timerSecondsTotal: number;
  photosCount: number;
}

export interface TeamStanding {
  teamName: string;
  members: ParticipantStanding[];
  points: number;
  completionPct: number;
}

export function computeStandings(bundle: SessionBundle): {
  participants: ParticipantStanding[];
  teams: TeamStanding[];
  overallCompletionPct: number;
  completedChallengesCount: number;
  totalChallengeInstances: number;
} {
  const activeLogs = getActiveLogs(bundle.logs);
  const { challenges, participants, session } = bundle;
  // Les défis photo/heure sont des créneaux souvenirs (0 pt, exclus du % global et du blocage de clôture)
  const scoredChallenges = challenges.filter((c) => c.type !== 'photo_periodic');
  const collectiveChallenges = scoredChallenges.filter((c) => c.scope === 'collective');
  const individualChallenges = scoredChallenges.filter((c) => c.scope === 'individual');
  const groupSize = Math.max(1, participants.length);

  const participantStandings: ParticipantStanding[] = participants.map((p) => {
    const profile: Profile = p.profile || {
      id: p.user_id,
      display_name: 'Participant',
      avatar_url: null,
      friend_code: 'RUSH#0000',
      created_at: p.joined_at,
    };

    const userLogs = activeLogs.filter((l) => l.user_id === p.user_id);
    let points = 0;
    let ratioSum = 0;
    let completedIndividual = 0;

    for (const c of individualChallenges) {
      const val = getUserContributionForChallenge(c, activeLogs, p.user_id);
      const rawRatio = c.target_value > 0 ? Math.max(0, val / c.target_value) : 0;
      const cappedRatio = Math.min(1, rawRatio);
      ratioSum += cappedRatio;
      // En coop/équipes, faire plus que sa part (ex: 600 sur 400/pers) valorise la contribution aux points MVP
      const pointsRatio = session.mode === 'competitive_solo' ? cappedRatio : rawRatio;
      points += Math.round(pointsRatio * c.points);
      if (cappedRatio >= 1) completedIndividual += 1;
    }

    // Contribution aux défis collectifs
    for (const c of collectiveChallenges) {
      const cLogs = activeLogs.filter((l) => l.challenge_id === c.id);
      const userContribution = userLogs
        .filter((l) => l.challenge_id === c.id)
        .reduce((acc, l) => acc + Number(l.delta_value), 0);
      const totalContribution = cLogs.reduce((acc, l) => acc + Number(l.delta_value), 0);
      if (session.mode === 'competitive_solo') {
        const ratio = getCompletionRatio(userContribution, c.target_value);
        points += Math.round(ratio * c.points);
      } else if (totalContribution > 0 && userContribution > 0) {
        const share = Math.min(1, userContribution / Math.max(c.target_value, totalContribution));
        points += Math.round(share * c.points);
      }
    }

    const repsTotal = userLogs
      .filter((l) => challenges.find((c) => c.id === l.challenge_id)?.type === 'counter')
      .reduce((acc, l) => acc + Math.max(0, Number(l.delta_value)), 0);

    const timerSecondsTotal = userLogs
      .filter((l) => challenges.find((c) => c.id === l.challenge_id)?.type === 'timer')
      .reduce((acc, l) => acc + Math.max(0, Number(l.delta_value)), 0);

    const photosCount = userLogs.filter((l) => Boolean(l.photo_path)).length;

    const completionPct =
      individualChallenges.length > 0
        ? Math.round((ratioSum / individualChallenges.length) * 100)
        : 100;

    return {
      userId: p.user_id,
      profile,
      teamName: p.team_name,
      points,
      completionPct,
      completedIndividual,
      totalIndividual: individualChallenges.length,
      actionsCount: userLogs.length,
      repsTotal,
      timerSecondsTotal,
      photosCount,
    };
  });

  participantStandings.sort((a, b) => b.points - a.points || b.completionPct - a.completionPct);

  // Calcul par équipe si mode competitive_teams (objectif "par personne" mutualisé par équipe)
  const teamNames = Array.from(
    new Set(participants.map((p) => p.team_name).filter((t): t is string => Boolean(t))),
  );

  const teams: TeamStanding[] = teamNames.map((teamName) => {
    const members = participantStandings.filter((s) => s.teamName === teamName);
    const memberIds = new Set(members.map((m) => m.userId));
    const teamSize = Math.max(1, members.length);
    let teamPoints = 0;
    let ratioSum = 0;
    let count = 0;

    for (const c of collectiveChallenges) {
      const val = getChallengePooledValue(c, activeLogs, memberIds);
      const ratio = getCompletionRatio(val, c.target_value);
      teamPoints += Math.round(ratio * c.points);
      ratioSum += ratio;
      count += 1;
    }

    for (const c of individualChallenges) {
      const val = getChallengePooledValue(c, activeLogs, memberIds);
      const target = c.target_value * teamSize;
      const ratio = getCompletionRatio(val, target);
      teamPoints += Math.round(ratio * c.points * teamSize);
      ratioSum += ratio;
      count += 1;
    }

    return {
      teamName,
      members,
      points: teamPoints,
      completionPct: count > 0 ? Math.round((ratioSum / count) * 100) : 0,
    };
  });

  teams.sort((a, b) => b.points - a.points || b.completionPct - a.completionPct);

  // Taux de complétion global de la session
  let totalRatio = 0;
  let totalInstances = 0;
  let completedInstances = 0;

  if (session.mode === 'competitive_solo') {
    for (const c of collectiveChallenges) {
      const val = getChallengePooledValue(c, activeLogs);
      const ratio = getCompletionRatio(val, c.target_value);
      totalRatio += ratio;
      totalInstances += 1;
      if (ratio >= 1) completedInstances += 1;
    }

    for (const p of participants) {
      for (const c of individualChallenges) {
        const val = getUserContributionForChallenge(c, activeLogs, p.user_id);
        const ratio = getCompletionRatio(val, c.target_value);
        totalRatio += ratio;
        totalInstances += 1;
        if (ratio >= 1) completedInstances += 1;
      }
    }
  } else if (session.mode === 'competitive_teams' && teamNames.length > 0) {
    // En mode équipes : chaque instance (défi, équipe) doit atteindre son objectif
    for (const teamName of teamNames) {
      const teamMembers = participants.filter((p) => p.team_name === teamName);
      const memberIds = new Set(teamMembers.map((m) => m.user_id));
      const teamSize = Math.max(1, teamMembers.length);

      for (const c of collectiveChallenges) {
        const val = getChallengePooledValue(c, activeLogs, memberIds);
        const ratio = getCompletionRatio(val, c.target_value);
        totalRatio += ratio;
        totalInstances += 1;
        if (ratio >= 1) completedInstances += 1;
      }

      for (const c of individualChallenges) {
        const val = getChallengePooledValue(c, activeLogs, memberIds);
        const target = c.target_value * teamSize;
        const ratio = getCompletionRatio(val, target);
        totalRatio += ratio;
        totalInstances += 1;
        if (ratio >= 1) completedInstances += 1;
      }
    }
  } else {
    // En coop : chaque défi non-photo compte une fois avec objectif mutualisé (ex: 400 × nb joueurs)
    for (const c of scoredChallenges) {
      const val = getChallengePooledValue(c, activeLogs);
      const target = getEffectiveChallengeTarget(c, session.mode, groupSize);
      const ratio = getCompletionRatio(val, target);
      totalRatio += ratio;
      totalInstances += 1;
      if (ratio >= 1) completedInstances += 1;
    }
  }

  const overallCompletionPct =
    totalInstances > 0 ? Math.round((totalRatio / totalInstances) * 100) : 0;

  return {
    participants: participantStandings,
    teams,
    overallCompletionPct,
    completedChallengesCount: completedInstances,
    totalChallengeInstances: totalInstances,
  };
}

export interface HourlyBucket {
  hourLabel: string;
  hourIndex: number;
  actions: number;
  reps: number;
  timerMinutes: number;
  photos: number;
}

export function computeHourlyActivity(bundle: SessionBundle): HourlyBucket[] {
  const hoursCount = Math.max(1, Math.min(24, Math.ceil(bundle.session.duration_seconds / 3600)));
  const buckets: HourlyBucket[] = Array.from({ length: hoursCount }, (_, idx) => ({
    hourLabel: `H${idx + 1}`,
    hourIndex: idx,
    actions: 0,
    reps: 0,
    timerMinutes: 0,
    photos: 0,
  }));

  const activeLogs = getActiveLogs(bundle.logs);
  if (activeLogs.length === 0) return buckets;

  const anchorMs = bundle.session.started_at
    ? new Date(bundle.session.started_at).getTime()
    : Math.min(...activeLogs.map((l) => new Date(l.created_at).getTime()));

  const challengeById = new Map(bundle.challenges.map((c) => [c.id, c]));

  for (const log of activeLogs) {
    const offsetSec = Math.max(0, (new Date(log.created_at).getTime() - anchorMs) / 1000);
    const idx = Math.min(hoursCount - 1, Math.floor(offsetSec / 3600));
    const bucket = buckets[idx];
    bucket.actions += 1;

    const challenge = challengeById.get(log.challenge_id);
    if (challenge?.type === 'counter') {
      bucket.reps += Math.max(0, Number(log.delta_value));
    } else if (challenge?.type === 'timer') {
      bucket.timerMinutes += Math.round((Math.max(0, Number(log.delta_value)) / 60) * 10) / 10;
    }
    if (log.photo_path) {
      bucket.photos += 1;
    }
  }

  return buckets;
}

export function computeSessionBadges(bundle: SessionBundle): SessionBadge[] {
  const { participants } = computeStandings(bundle);
  const activeLogs = getActiveLogs(bundle.logs);
  if (participants.length === 0 || activeLogs.length === 0) return [];

  const badges: SessionBadge[] = [];

  // 1. MVP (plus de points)
  const mvp = participants[0];
  if (mvp && mvp.points > 0) {
    badges.push({
      id: 'mvp',
      title: 'MVP de la session',
      description: 'Plus gros score cumulé sur les défis',
      icon: 'crown',
      userId: mvp.userId,
      userName: mvp.profile.display_name,
      metricLabel: `${mvp.points} pts`,
    });
  }

  // 2. Machine à répétitions
  const topReps = [...participants].sort((a, b) => b.repsTotal - a.repsTotal)[0];
  if (topReps && topReps.repsTotal > 0) {
    badges.push({
      id: 'reps-king',
      title: 'Machine à répétitions',
      description: 'Record de répétitions sur la session',
      icon: 'flame',
      userId: topReps.userId,
      userName: topReps.profile.display_name,
      metricLabel: `${Math.round(topReps.repsTotal)} reps`,
    });
  }

  // 3. Mental d'acier (chrono)
  const topTimer = [...participants].sort((a, b) => b.timerSecondsTotal - a.timerSecondsTotal)[0];
  if (topTimer && topTimer.timerSecondsTotal > 0) {
    badges.push({
      id: 'timer-king',
      title: "Mental d'acier",
      description: 'Plus longue durée cumulée au chrono',
      icon: 'timer',
      userId: topTimer.userId,
      userName: topTimer.profile.display_name,
      metricLabel: formatHumanDuration(topTimer.timerSecondsTotal),
    });
  }

  // 4. Photographe officiel
  const topPhoto = [...participants].sort((a, b) => b.photosCount - a.photosCount)[0];
  if (topPhoto && topPhoto.photosCount > 0) {
    badges.push({
      id: 'photographer',
      title: 'Photographe officiel',
      description: 'A immortalisé un max de moments',
      icon: 'camera',
      userId: topPhoto.userId,
      userName: topPhoto.profile.display_name,
      metricLabel: `${topPhoto.photosCount} photo${topPhoto.photosCount > 1 ? 's' : ''}`,
    });
  }

  // 5. Plus grosse série d'un coup
  const challengeById = new Map(bundle.challenges.map((c) => [c.id, c]));
  const counterLogs = activeLogs.filter((l) => challengeById.get(l.challenge_id)?.type === 'counter');
  const bestSet = counterLogs.sort((a, b) => Number(b.delta_value) - Number(a.delta_value))[0];
  if (bestSet) {
    const user = participants.find((p) => p.userId === bestSet.user_id);
    const ch = challengeById.get(bestSet.challenge_id);
    if (user && ch) {
      badges.push({
        id: 'best-set',
        title: 'Grosse série',
        description: `Meilleure série en une fois sur ${ch.title}`,
        icon: 'zap',
        userId: user.userId,
        userName: user.profile.display_name,
        metricLabel: `+${bestSet.delta_value} ${ch.unit}`.trim(),
      });
    }
  }

  return badges;
}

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

export function getParticipantName(participants: SessionParticipant[], userId: string): string {
  return participants.find((p) => p.user_id === userId)?.profile?.display_name || 'Un joueur';
}

export interface ChallengeTargetPace {
  remainingValue: number;
  remainingSeconds: number;
  ratePerHour: number;
  perPersonRatePerHour: number | null;
  perPersonRemainingValue: number | null;
  status: 'waiting' | 'active' | 'paused';
  isUnderOneHour: boolean;
  label: string;
  perPersonLabel: string | null;
}

export function computeChallengeTargetPace(params: {
  challenge: Challenge;
  currentValue: number;
  effectiveTarget: number;
  remainingSeconds: number;
  sessionStatus: Session['status'];
  groupSize?: number;
}): ChallengeTargetPace | null {
  const { challenge, currentValue, effectiveTarget, remainingSeconds, sessionStatus, groupSize } =
    params;
  if (sessionStatus === 'completed' || challenge.type === 'boolean') return null;
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) return null;
  if (!Number.isFinite(effectiveTarget) || effectiveTarget <= 0) return null;

  const safeCurrent = Number.isFinite(currentValue) ? Math.max(0, currentValue) : 0;
  const remainingValue = Math.max(0, effectiveTarget - safeCurrent);
  if (remainingValue <= 0) return null;

  const remainingHours = remainingSeconds / 3600;
  const isUnderOneHour = remainingSeconds < 3600;
  const normalizedGroupSize =
    typeof groupSize === 'number' && Number.isFinite(groupSize) && groupSize > 1
      ? Math.floor(groupSize)
      : 1;
  const hasPerPersonSplit =
    normalizedGroupSize > 1 && (challenge.type === 'counter' || challenge.type === 'timer');

  const ratePerHour =
    challenge.type === 'photo_periodic'
      ? Math.max(0.1, Math.ceil((remainingValue / remainingHours) * 10) / 10)
      : Math.ceil(remainingValue / remainingHours);

  const perPersonRatePerHour = hasPerPersonSplit
    ? Math.ceil(remainingValue / (remainingHours * normalizedGroupSize))
    : null;
  const perPersonRemainingValue = hasPerPersonSplit
    ? Math.ceil(remainingValue / normalizedGroupSize)
    : null;

  const unitSuffix = challenge.unit ? ` ${challenge.unit}` : '';

  if (!isUnderOneHour) {
    const hours = Math.floor(remainingSeconds / 3600);
    const mins = Math.floor((remainingSeconds % 3600) / 60);
    const timeStr = mins >= 5 ? `${hours}h${String(mins).padStart(2, '0')}` : `${hours}h`;
    const prefix =
      sessionStatus === 'waiting'
        ? `Prévu sur ${timeStr}`
        : sessionStatus === 'paused'
          ? `En pause (${timeStr})`
          : `Il reste ${timeStr}`;
    const suffix = sessionStatus === 'waiting' ? 'conseillé' : 'pour finir';

    if (challenge.type === 'counter') {
      return {
        remainingValue,
        remainingSeconds,
        ratePerHour,
        perPersonRatePerHour,
        perPersonRemainingValue,
        status: sessionStatus,
        isUnderOneHour: false,
        label: `${prefix} → ${ratePerHour}${unitSuffix}/h ${suffix}`,
        perPersonLabel:
          perPersonRatePerHour !== null
            ? `soit ~${perPersonRatePerHour}${unitSuffix}/h par pers.`
            : null,
      };
    }

    if (challenge.type === 'timer') {
      return {
        remainingValue,
        remainingSeconds,
        ratePerHour,
        perPersonRatePerHour,
        perPersonRemainingValue,
        status: sessionStatus,
        isUnderOneHour: false,
        label: `${prefix} → ${formatHumanDuration(ratePerHour)}/h ${suffix}`,
        perPersonLabel:
          perPersonRatePerHour !== null
            ? `soit ~${formatHumanDuration(perPersonRatePerHour)}/h par pers.`
            : null,
      };
    }

    // photo_periodic
    const unitLabel = ratePerHour > 1 ? 'photos' : 'photo';
    return {
      remainingValue,
      remainingSeconds,
      ratePerHour,
      perPersonRatePerHour: null,
      perPersonRemainingValue: null,
      status: sessionStatus,
      isUnderOneHour: false,
      label: `${prefix} → ${ratePerHour} ${unitLabel}/h ${suffix}`,
      perPersonLabel: null,
    };
  }

  // Moins d'une heure restante : afficher le reste concret plutôt qu'un taux horaire gonflé
  const mins = Math.max(1, Math.ceil(remainingSeconds / 60));
  const timeStr = `${mins} min`;
  const prefix =
    sessionStatus === 'waiting'
      ? `Prévu sur ${timeStr}`
      : sessionStatus === 'paused'
        ? `En pause (${timeStr})`
        : `Il reste ${timeStr}`;

  if (challenge.type === 'counter') {
    const remRounded = Math.ceil(remainingValue);
    const tail =
      sessionStatus === 'waiting'
        ? `${remRounded}${unitSuffix} à faire`
        : `encore ${remRounded}${unitSuffix} pour finir`;
    return {
      remainingValue,
      remainingSeconds,
      ratePerHour,
      perPersonRatePerHour,
      perPersonRemainingValue,
      status: sessionStatus,
      isUnderOneHour: true,
      label: `${prefix} → ${tail}`,
      perPersonLabel:
        perPersonRemainingValue !== null
          ? `soit ~${perPersonRemainingValue}${unitSuffix}/pers.`
          : null,
    };
  }

  if (challenge.type === 'timer') {
    const tail =
      sessionStatus === 'waiting'
        ? `${formatHumanDuration(remainingValue)} à tenir`
        : `encore ${formatHumanDuration(remainingValue)} à tenir`;
    return {
      remainingValue,
      remainingSeconds,
      ratePerHour,
      perPersonRatePerHour,
      perPersonRemainingValue,
      status: sessionStatus,
      isUnderOneHour: true,
      label: `${prefix} → ${tail}`,
      perPersonLabel:
        perPersonRemainingValue !== null
          ? `soit ~${formatHumanDuration(perPersonRemainingValue)}/pers.`
          : null,
    };
  }

  const remRounded = Math.ceil(remainingValue);
  const photoPlural = remRounded > 1 ? 's' : '';
  const tail =
    sessionStatus === 'waiting'
      ? `${remRounded} photo${photoPlural} à prendre`
      : `encore ${remRounded} photo${photoPlural}`;
  return {
    remainingValue,
    remainingSeconds,
    ratePerHour,
    perPersonRatePerHour: null,
    perPersonRemainingValue: null,
    status: sessionStatus,
    isUnderOneHour: true,
    label: `${prefix} → ${tail}`,
    perPersonLabel: null,
  };
}

export interface PersonalRecordHit {
  kind: 'counter' | 'timer';
  value: number;
  previousBest: number;
  unit: string;
  challengeTitle: string;
}

export function detectPersonalRecord(params: {
  userId: string;
  challenge: Challenge;
  deltaValue: number;
  bundles: SessionBundle[];
  excludeLogId?: string;
}): PersonalRecordHit | null {
  const { userId, challenge, deltaValue, bundles, excludeLogId } = params;
  if (deltaValue <= 0) return null;
  if (challenge.type !== 'counter' && challenge.type !== 'timer') return null;

  const targetCanonical = resolveCanonicalExercise({
    exercise_id: challenge.exercise_id,
    title: challenge.title,
    unit: challenge.unit,
    category: challenge.category,
    type: challenge.type,
  });
  const targetCounterKey = targetCanonical
    ? `canonical:${targetCanonical.id}`
    : buildCustomExerciseKey('counter', challenge.unit || challenge.title);
  let previousBest = 0;

  for (const bundle of bundles) {
    const chMap = new Map(bundle.challenges.map((c) => [c.id, c]));
    const activeLogs = getActiveLogs(bundle.logs);

    for (const log of activeLogs) {
      if (log.user_id !== userId) continue;
      if (excludeLogId && log.id === excludeLogId) continue;

      const ch = chMap.get(log.challenge_id);
      if (!ch || ch.type !== challenge.type) continue;

      if (challenge.type === 'counter') {
        const canonical = resolveCanonicalExercise({
          exercise_id: ch.exercise_id,
          title: ch.title,
          unit: ch.unit,
          category: ch.category,
          type: ch.type,
        });
        const key = canonical
          ? `canonical:${canonical.id}`
          : buildCustomExerciseKey('counter', ch.unit || ch.title);
        if (key !== targetCounterKey) continue;
      }

      const val = Math.max(0, Number(log.delta_value));
      if (val > previousBest) {
        previousBest = val;
      }
    }
  }

  if (previousBest <= 0 || deltaValue <= previousBest) {
    return null;
  }

  return {
    kind: challenge.type,
    value: deltaValue,
    previousBest,
    unit: challenge.type === 'timer' ? 's' : challenge.unit || 'reps',
    challengeTitle: challenge.title,
  };
}

/** Calcule le ratio de complétion (0..1) d'un défi du point de vue d'un participant donné. */
export function computeChallengeRatioForViewer(
  bundle: SessionBundle,
  challenge: Challenge,
  viewerId: string,
): number {
  const { session, participants, logs } = bundle;
  const myParticipant = participants.find((p) => p.user_id === viewerId);
  const scopedParticipants =
    session.mode === 'competitive_teams' && myParticipant?.team_name
      ? participants.filter((p) => p.team_name === myParticipant.team_name)
      : participants;
  const scopedMemberIds =
    session.mode === 'competitive_teams' && myParticipant?.team_name
      ? new Set(scopedParticipants.map((p) => p.user_id))
      : undefined;

  const effectiveTarget = getEffectiveChallengeTarget(
    challenge,
    session.mode,
    scopedParticipants.length,
  );
  const currentVal =
    session.mode === 'competitive_solo' && challenge.scope === 'individual'
      ? getUserContributionForChallenge(challenge, logs, viewerId)
      : getChallengePooledValue(challenge, logs, scopedMemberIds);

  return getCompletionRatio(currentVal, effectiveTarget);
}

/**
 * Sépare les défis encore en cours et ceux déjà terminés en conservant leur ordre relatif,
 * afin d'afficher systématiquement les défis terminés en bas de liste.
 */
export function sortChallengesByCompletion(
  challenges: Challenge[],
  completionMap: ReadonlyMap<string, boolean>,
): {
  active: Challenge[];
  completed: Challenge[];
  ordered: Challenge[];
} {
  const active: Challenge[] = [];
  const completed: Challenge[] = [];

  for (const challenge of challenges) {
    if (completionMap.get(challenge.id)) {
      completed.push(challenge);
    } else {
      active.push(challenge);
    }
  }

  return {
    active,
    completed,
    ordered: [...active, ...completed],
  };
}

export interface SessionGlobalPace {
  status: 'waiting' | 'completed' | 'ahead' | 'on_track' | 'behind';
  timePct: number;
  completionPct: number;
  deltaPct: number;
  label: string;
}

/**
 * Compare l'avancement global des défis au pourcentage de temps écoulé
 * afin d'indiquer si le groupe est en avance, dans le rythme ou en retard.
 */
export function computeSessionGlobalPace(
  session: Session,
  overallCompletionPct: number,
  nowMs = Date.now(),
): SessionGlobalPace {
  const safeCompletion = Math.max(0, Math.min(100, Math.round(overallCompletionPct)));
  if (session.status === 'waiting') {
    return {
      status: 'waiting',
      timePct: 0,
      completionPct: safeCompletion,
      deltaPct: 0,
      label: 'Prêt au départ',
    };
  }
  const elapsed = getSessionElapsedSeconds(session, nowMs);
  const timePct = Math.min(100, Math.round((elapsed / Math.max(1, session.duration_seconds)) * 100));
  const deltaPct = safeCompletion - timePct;

  if (session.status === 'completed' || safeCompletion >= 100) {
    return {
      status: 'completed',
      timePct,
      completionPct: safeCompletion,
      deltaPct,
      label: safeCompletion >= 100 ? 'Objectif 100 % atteint !' : `Terminé à ${safeCompletion}%`,
    };
  }

  if (deltaPct >= 5) {
    return {
      status: 'ahead',
      timePct,
      completionPct: safeCompletion,
      deltaPct,
      label: `En avance (+${deltaPct}%)`,
    };
  }

  if (deltaPct <= -5) {
    return {
      status: 'behind',
      timePct,
      completionPct: safeCompletion,
      deltaPct,
      label: `En retard (${deltaPct}%)`,
    };
  }

  return {
    status: 'on_track',
    timePct,
    completionPct: safeCompletion,
    deltaPct,
    label: 'Dans le rythme',
  };
}

export interface NextPhotoSlotCountdown {
  challenge: Challenge;
  currentSlot: number;
  nextSlot: number | null;
  currentSlotFilled: boolean;
  secondsUntilNextSlot: number | null;
  allSlotsFilled: boolean;
}

/**
 * Calcule l'état du créneau photo courant et le temps restant avant le prochain créneau
 * (en ignorant toujours les logs soft-deleted).
 */
export function getNextPhotoSlotCountdown(
  session: Session,
  challenge: Challenge,
  logs: ProgressLog[],
  nowMs = Date.now(),
): NextPhotoSlotCountdown | null {
  if (challenge.type !== 'photo_periodic') return null;

  const totalSlots = Math.max(1, Math.round(challenge.target_value));
  const intervalSeconds = Math.max(60, (challenge.interval_minutes || 60) * 60);
  const currentSlot = getCurrentPhotoSlot(session, challenge, nowMs);
  const activeChallengeLogs = getActiveLogs(logs).filter((l) => l.challenge_id === challenge.id);
  const filledSlots = new Set(
    activeChallengeLogs
      .map((l) => l.slot_index)
      .filter((s): s is number => typeof s === 'number' && s >= 1 && s <= totalSlots),
  );

  const allSlotsFilled = filledSlots.size >= totalSlots;
  const currentSlotFilled = filledSlots.has(currentSlot);

  if (allSlotsFilled || session.status === 'completed') {
    return {
      challenge,
      currentSlot,
      nextSlot: null,
      currentSlotFilled,
      secondsUntilNextSlot: null,
      allSlotsFilled,
    };
  }

  if (session.status === 'waiting') {
    return {
      challenge,
      currentSlot: 1,
      nextSlot: 1,
      currentSlotFilled: false,
      secondsUntilNextSlot: 0,
      allSlotsFilled: false,
    };
  }

  const nextSlot = currentSlot < totalSlots ? currentSlot + 1 : null;
  if (nextSlot === null) {
    return {
      challenge,
      currentSlot,
      nextSlot: null,
      currentSlotFilled,
      secondsUntilNextSlot: null,
      allSlotsFilled,
    };
  }

  const elapsed = getSessionElapsedSeconds(session, nowMs);
  const nextSlotStartsAt = (nextSlot - 1) * intervalSeconds;
  const secondsUntilNextSlot = Math.max(0, nextSlotStartsAt - elapsed);

  return {
    challenge,
    currentSlot,
    nextSlot,
    currentSlotFilled,
    secondsUntilNextSlot,
    allSlotsFilled: false,
  };
}

/**
 * Retourne vrai uniquement si la session possède au moins un défi et que 100 % des
 * instances de défis (coop, compétitif solo ou équipes) sont validées, en ignorant
 * strictement les logs soft-deleted (`deleted_at !== null`).
 */
export function isSessionFullyCompleted(bundle: SessionBundle): boolean {
  if (bundle.challenges.length === 0) return false;
  const standings = computeStandings(bundle);
  if (standings.totalChallengeInstances <= 0) return false;
  return standings.completedChallengesCount >= standings.totalChallengeInstances;
}

export interface VictoryPodiumEntry {
  rank: number;
  id: string;
  name: string;
  avatarUrl: string | null;
  points: number;
  completionPct: number;
  membersCount?: number;
}

export interface VictorySummary {
  elapsedSeconds: number;
  savedSeconds: number;
  totalPoints: number;
  completedInstances: number;
  totalInstances: number;
  podiumKind: 'teams' | 'participants';
  podium: VictoryPodiumEntry[];
}

/**
 * Calcule le résumé de victoire d'une session (temps réalisé, temps économisé,
 * score global et top 3 podium selon le mode de jeu).
 */
export function computeVictorySummary(
  bundle: SessionBundle,
  nowMs = Date.now(),
): VictorySummary {
  const standings = computeStandings(bundle);
  const elapsedSeconds = getSessionElapsedSeconds(bundle.session, nowMs);
  const savedSeconds = Math.max(0, bundle.session.duration_seconds - elapsedSeconds);
  const useTeams = bundle.session.mode === 'competitive_teams' && standings.teams.length > 0;

  const totalPoints = useTeams
    ? standings.teams.reduce((acc, team) => acc + team.points, 0)
    : standings.participants.reduce((acc, p) => acc + p.points, 0);

  const podium: VictoryPodiumEntry[] = useTeams
    ? standings.teams.slice(0, 3).map((team, idx) => ({
        rank: idx + 1,
        id: team.teamName,
        name: team.teamName,
        avatarUrl: null,
        points: team.points,
        completionPct: team.completionPct,
        membersCount: team.members.length,
      }))
    : standings.participants.slice(0, 3).map((p, idx) => ({
        rank: idx + 1,
        id: p.userId,
        name: p.profile.display_name,
        avatarUrl: p.profile.avatar_url,
        points: p.points,
        completionPct: p.completionPct,
      }));

  return {
    elapsedSeconds,
    savedSeconds,
    totalPoints,
    completedInstances: standings.completedChallengesCount,
    totalInstances: standings.totalChallengeInstances,
    podiumKind: useTeams ? 'teams' : 'participants',
    podium,
  };
}

export interface LastPhotoOpportunity {
  challenge: Challenge;
  nextSlot: number;
  filledCount: number;
  totalSlots: number;
}

/**
 * Retourne le premier défi `photo_periodic` ayant encore un créneau libre une fois
 * que tous les défis non-photo de la session sont validés, en ignorant les logs soft-deleted.
 */
export function getPendingLastPhotoOpportunity(
  bundle: SessionBundle,
  nowMs = Date.now(),
): LastPhotoOpportunity | null {
  if (!isSessionFullyCompleted(bundle)) return null;

  const activeLogs = getActiveLogs(bundle.logs);
  const photoChallenges = bundle.challenges.filter((c) => c.type === 'photo_periodic');

  for (const challenge of photoChallenges) {
    const totalSlots = Math.max(1, Math.round(challenge.target_value));
    const filledSlots = new Set(
      activeLogs
        .filter((l) => l.challenge_id === challenge.id)
        .map((l) => l.slot_index)
        .filter(
          (s): s is number =>
            typeof s === 'number' && Number.isInteger(s) && s >= 1 && s <= totalSlots,
        ),
    );
    const filledCount = filledSlots.size;
    if (filledCount >= totalSlots) continue;

    const currentSlot = getCurrentPhotoSlot(bundle.session, challenge, nowMs);
    let nextSlot = currentSlot;
    if (currentSlot < 1 || currentSlot > totalSlots || filledSlots.has(currentSlot)) {
      for (let slot = 1; slot <= totalSlots; slot += 1) {
        if (!filledSlots.has(slot)) {
          nextSlot = slot;
          break;
        }
      }
    }

    return {
      challenge,
      nextSlot,
      filledCount,
      totalSlots,
    };
  }

  return null;
}

/**
 * Compte la fréquence des durées de session de l'utilisateur (hors `excludeSeconds`, défaut 3600s),
 * trie par fréquence décroissante puis date la plus récente en cas d'égalité, et complète
 * sans doublon jusqu'à `limit` (défaut 3) avec `fallbacksSeconds` (défaut `[1800, 7200, 21600]`).
 */
export function getFrequentSessionDurations(
  bundles: SessionBundle[],
  options?: { excludeSeconds?: number; limit?: number; fallbacksSeconds?: number[] },
): number[] {
  const excludeSeconds = options?.excludeSeconds ?? 3600;
  const limit = Math.max(0, Math.floor(options?.limit ?? 3));
  if (limit === 0) return [];

  const fallbacksSeconds = options?.fallbacksSeconds ?? [1800, 7200, 21600];

  const statsByDuration = new Map<number, { duration: number; count: number; latestMs: number }>();

  for (const bundle of bundles) {
    const duration = Math.round(bundle.session.duration_seconds);
    if (!Number.isFinite(duration) || duration <= 0 || duration === excludeSeconds) continue;

    const rawDate = bundle.session.started_at || bundle.session.created_at;
    const parsedMs = new Date(rawDate).getTime();
    const sessionMs = Number.isFinite(parsedMs) ? parsedMs : 0;

    const prev = statsByDuration.get(duration);
    if (!prev) {
      statsByDuration.set(duration, { duration, count: 1, latestMs: sessionMs });
    } else {
      prev.count += 1;
      if (sessionMs > prev.latestMs) {
        prev.latestMs = sessionMs;
      }
    }
  }

  const sorted = Array.from(statsByDuration.values()).sort(
    (a, b) => b.count - a.count || b.latestMs - a.latestMs || a.duration - b.duration,
  );

  const result: number[] = [];
  const seen = new Set<number>();

  for (const entry of sorted) {
    if (result.length >= limit) break;
    seen.add(entry.duration);
    result.push(entry.duration);
  }

  for (const rawFallback of fallbacksSeconds) {
    if (result.length >= limit) break;
    const fb = Math.round(rawFallback);
    if (!Number.isFinite(fb) || fb <= 0 || fb === excludeSeconds || seen.has(fb)) continue;
    seen.add(fb);
    result.push(fb);
  }

  return result;
}
