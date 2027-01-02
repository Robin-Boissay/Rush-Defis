import {
  CheckCircle2,
  Clock,
  Dumbbell,
  Gamepad2,
  Pause,
  Sparkles,
  TrendingUp,
  User,
  Users,
} from 'lucide-react';
import type { Challenge } from '../../types';
import { formatChallengeValue } from '../../lib/format';
import type { ChallengeTargetPace } from '../../lib/stats';
import type { ChallengeContribution } from './types';

const CATEGORY_META: Record<Challenge['category'], { label: string; Icon: typeof CheckCircle2 }> = {
  sport: { label: 'Sport', Icon: Dumbbell },
  gaming: { label: 'Gaming', Icon: Gamepad2 },
  fun: { label: 'Fun', Icon: Sparkles },
  other: { label: 'Autre', Icon: CheckCircle2 },
};

export interface ChallengeDetailsMetaProps {
  challenge: Challenge;
  isPooledPerPerson: boolean;
  scopedParticipantsCount: number;
  targetPace: ChallengeTargetPace | null;
  showTargetPace: boolean;
  hasContributions: boolean;
  contributions: ChallengeContribution[];
  currentUserId: string;
  withTopBorder?: boolean;
}

export function ChallengeDetailsMeta({
  challenge,
  isPooledPerPerson,
  scopedParticipantsCount,
  targetPace,
  showTargetPace,
  hasContributions,
  contributions,
  currentUserId,
  withTopBorder = true,
}: ChallengeDetailsMetaProps) {
  const categoryInfo = CATEGORY_META[challenge.category] ?? CATEGORY_META.other;
  const CatIcon = categoryInfo.Icon;

  const scopeLabel =
    challenge.scope === 'collective'
      ? 'Collectif'
      : isPooledPerPerson
        ? `Par pers. ×${Math.max(1, scopedParticipantsCount)}`
        : 'Perso';
  const ScopeIcon = challenge.scope === 'collective' || isPooledPerPerson ? Users : User;

  return (
    <div
      className={`space-y-2 text-[11px] text-ink-muted ${
        withTopBorder ? 'border-t border-hairline pt-2' : ''
      }`}
    >
      {/* Catégorie, portée détaillée et base partagée */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="inline-flex items-center gap-1 font-medium text-ink-secondary">
          <CatIcon className="h-3 w-3 shrink-0 text-ink-muted" />
          {categoryInfo.label}
        </span>

        <span className="inline-flex items-center gap-1 font-mono-num text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-secondary">
          <ScopeIcon className="h-3 w-3 shrink-0 text-ink-muted" />
          {scopeLabel}
        </span>

        {isPooledPerPerson && challenge.type !== 'boolean' && (
          <span>
            · Base {formatChallengeValue(challenge.type, challenge.target_value, challenge.unit)}
            /pers. · Total partagé
          </span>
        )}
      </div>

      {/* Rythme conseillé (affiché ici quand il n'est pas en alerte sur la carte principale) */}
      {showTargetPace && targetPace && (
        <div
          className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
            targetPace.status === 'paused'
              ? 'text-copper'
              : targetPace.status === 'waiting'
                ? 'text-steel'
                : targetPace.isUnderOneHour
                  ? 'text-copper'
                  : 'text-ink-secondary'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {targetPace.status === 'paused' ? (
              <Pause className="h-3 w-3 shrink-0" />
            ) : targetPace.status === 'waiting' ? (
              <Clock className="h-3 w-3 shrink-0" />
            ) : (
              <TrendingUp
                className={`h-3 w-3 shrink-0 ${
                  targetPace.isUnderOneHour ? 'text-copper' : 'text-sage'
                }`}
              />
            )}
            <span>{targetPace.label}</span>
          </span>
          {targetPace.perPersonLabel && (
            <span className="font-mono-num text-ink-muted">· {targetPace.perPersonLabel}</span>
          )}
        </div>
      )}

      {/* Répartition par joueur */}
      {hasContributions && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-mono-num text-[10px] uppercase tracking-wider text-ink-muted">
            Répartition :
          </span>
          {contributions.map((c) => (
            <span
              key={c.userId}
              className={`inline-flex items-baseline gap-1 ${
                c.userId === currentUserId ? 'font-semibold text-ink' : ''
              }`}
            >
              <span>{c.name}</span>
              <span className="font-mono-num font-bold">
                {formatChallengeValue(challenge.type, c.value, '')}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
