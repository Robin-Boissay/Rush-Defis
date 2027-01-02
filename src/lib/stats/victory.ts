import type { Challenge, SessionBundle } from '../../types';
import { getCurrentPhotoSlot, getSessionElapsedSeconds, hasSessionTimeLimit } from './clock';
import { computeStandings, getActiveLogs, isSessionFullyCompleted } from './standings';

export interface VictoryPodiumEntry {
  rank: number;
  id: string;
  name: string;
  avatarUrl: string | null;
  points: number;
  completionPct: number;
  membersCount?: number;
  finishElapsedSeconds?: number | null;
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
 * score global et top 3 podium selon le mode de jeu et la règle de classement).
 */
export function computeVictorySummary(
  bundle: SessionBundle,
  nowMs = Date.now(),
): VictorySummary {
  const standings = computeStandings(bundle);
  const elapsedSeconds = getSessionElapsedSeconds(bundle.session, nowMs);
  const savedSeconds = hasSessionTimeLimit(bundle.session)
    ? Math.max(0, bundle.session.duration_seconds - elapsedSeconds)
    : 0;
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
        finishElapsedSeconds: p.finishElapsedSeconds ?? null,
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
