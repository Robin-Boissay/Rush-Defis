import type {
  Challenge,
  Profile,
  ProgressLog,
  SessionBadge,
  SessionBundle,
  SessionMode,
  SessionParticipant,
} from '../../types';
import { formatHumanDuration } from '../format';
import { buildCustomExerciseKey, resolveCanonicalExercise } from '../exercises';
import { getCurrentPhotoSlot, getSessionElapsedSeconds } from './clock';

export function getActiveLogs(logs: ProgressLog[]): ProgressLog[] {
  return logs.filter((l) => !l.deleted_at);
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

export function getParticipantName(participants: SessionParticipant[], userId: string): string {
  return participants.find((p) => p.user_id === userId)?.profile?.display_name || 'Un joueur';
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
