import { Camera, CheckSquare, Hash, Timer } from 'lucide-react';
import type { ChallengeType, SessionMode } from '../../types';

export type WizardStep = 1 | 2 | 3;

export function formatDurationChip(totalSeconds: number): string {
  const totalMinutes = Math.max(1, Math.round(totalSeconds / 60));
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export const MODE_LABELS: Record<SessionMode, string> = {
  coop: 'Coopératif',
  competitive_solo: 'Compétitif Solo',
  competitive_teams: 'Équipes',
};

export const TYPE_META: Record<ChallengeType, { label: string; icon: typeof CheckSquare }> = {
  boolean: { label: 'Validation', icon: CheckSquare },
  counter: { label: 'Compteur', icon: Hash },
  timer: { label: 'Chrono (durée)', icon: Timer },
  photo_periodic: { label: 'Photo / heure', icon: Camera },
};

export const WIZARD_STEPS: { id: WizardStep; shortLabel: string; fullLabel: string }[] = [
  { id: 1, shortLabel: 'Format', fullLabel: 'Format & durée' },
  { id: 2, shortLabel: 'Défis', fullLabel: 'Défis' },
  { id: 3, shortLabel: 'Lancer', fullLabel: 'Amis & lancement' },
];
