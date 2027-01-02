import { formatHumanDuration } from '../format';
import type { ParticipantStanding } from './standings';

export interface CoopContributionEntry {
  userId: string;
  sharePct: number;
  volumeLabel: string;
}

function buildVolumeLabel(participant: ParticipantStanding): string {
  const parts: string[] = [];
  const roundedReps = Math.round(Math.max(0, participant.repsTotal));
  const roundedTimerSeconds = Math.round(Math.max(0, participant.timerSecondsTotal));
  const photosCount = Math.max(0, Math.round(participant.photosCount));
  const actionsCount = Math.max(0, Math.round(participant.actionsCount));

  if (roundedReps > 0) {
    parts.push(`${roundedReps} reps`);
  }
  if (roundedTimerSeconds > 0) {
    parts.push(formatHumanDuration(roundedTimerSeconds));
  }
  if (photosCount > 0) {
    parts.push(`${photosCount} photo${photosCount > 1 ? 's' : ''}`);
  }

  if (parts.length > 0) {
    return parts.join(' · ');
  }

  if (actionsCount > 0) {
    return `${actionsCount} action${actionsCount > 1 ? 's' : ''}`;
  }

  return 'Aucune action';
}

/**
 * Calcule la part de contribution (0..100, somme normalisée à 100 % par la méthode
 * du plus fort reste) et le libellé de volume réel de chaque participant en mode Coop.
 */
export function computeCoopContributionShares(
  participants: ParticipantStanding[],
): Map<string, CoopContributionEntry> {
  const result = new Map<string, CoopContributionEntry>();
  if (participants.length === 0) return result;

  const pointsTotal = participants.reduce((acc, p) => acc + Math.max(0, p.points), 0);
  const usePoints = pointsTotal > 0;
  const weights = participants.map((p) =>
    usePoints ? Math.max(0, p.points) : Math.max(0, p.actionsCount),
  );
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  if (totalWeight <= 0) {
    for (const participant of participants) {
      result.set(participant.userId, {
        userId: participant.userId,
        sharePct: 0,
        volumeLabel: buildVolumeLabel(participant),
      });
    }
    return result;
  }

  const allocations = participants.map((participant, index) => {
    const weight = weights[index];
    const exact = (weight / totalWeight) * 100;
    const base = Math.floor(exact);
    return {
      participant,
      index,
      weight,
      base,
      remainder: exact - base,
    };
  });

  const remaining = 100 - allocations.reduce((acc, item) => acc + item.base, 0);

  if (remaining > 0) {
    const byLargestRemainder = [...allocations]
      .filter((item) => item.weight > 0)
      .sort((a, b) => {
        if (Math.abs(b.remainder - a.remainder) > 1e-12) {
          return b.remainder - a.remainder;
        }
        if (b.weight !== a.weight) {
          return b.weight - a.weight;
        }
        return a.index - b.index;
      });

    for (let i = 0; i < remaining && byLargestRemainder.length > 0; i += 1) {
      byLargestRemainder[i % byLargestRemainder.length].base += 1;
    }
  }

  for (const item of allocations) {
    result.set(item.participant.userId, {
      userId: item.participant.userId,
      sharePct: item.base,
      volumeLabel: buildVolumeLabel(item.participant),
    });
  }

  return result;
}
