import { useState } from 'react';
import { CheckCircle2, Lock, Medal } from 'lucide-react';
import type { AchievementTier, CareerAchievement } from '../lib/achievements';

interface ProfileTrophiesSectionProps {
  achievements: CareerAchievement[];
}

type TrophyFilter = 'all' | 'unlocked' | AchievementTier;

const TIER_STYLES: Record<
  AchievementTier,
  { label: string; border: string; badge: string; bar: string; counter: string }
> = {
  bronze: {
    label: 'Bronze',
    border: 'border-copper/30 bg-surface-elevated/45',
    badge: 'border border-copper/30 bg-copper-soft/70 text-copper',
    bar: 'bg-copper',
    counter: 'text-copper',
  },
  silver: {
    label: 'Argent',
    border: 'border-hairline-strong bg-surface-elevated/60',
    badge: 'border border-hairline-strong bg-surface-elevated text-ink',
    bar: 'bg-ink-secondary',
    counter: 'text-ink',
  },
  gold: {
    label: 'Or',
    border: 'border-copper/45 bg-copper-soft/80',
    badge: 'border border-copper/45 bg-copper-soft text-copper',
    bar: 'bg-copper',
    counter: 'text-copper',
  },
  diamond: {
    label: 'Diamant',
    border: 'border-steel/45 bg-steel-soft/80',
    badge: 'border border-steel/35 bg-steel-soft text-steel',
    bar: 'bg-steel',
    counter: 'text-steel',
  },
};

const TIERS_ORDER: AchievementTier[] = ['bronze', 'silver', 'gold', 'diamond'];

const FILTER_OPTIONS: { key: TrophyFilter; label: string }[] = [
  { key: 'all', label: 'Tous' },
  { key: 'unlocked', label: 'Débloqués' },
  { key: 'bronze', label: 'Bronze' },
  { key: 'silver', label: 'Argent' },
  { key: 'gold', label: 'Or' },
  { key: 'diamond', label: 'Diamant' },
];

export function ProfileTrophiesSection({ achievements }: ProfileTrophiesSectionProps) {
  const [filter, setFilter] = useState<TrophyFilter>('all');

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const overallPct =
    achievements.length > 0 ? Math.round((unlockedCount / achievements.length) * 100) : 0;

  const filtered = achievements.filter((a) => {
    if (filter === 'all') return true;
    if (filter === 'unlocked') return a.unlocked;
    return a.tier === filter;
  });

  return (
    <div className="space-y-5">
      {/* Bilan global des trophées */}
      <section className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <Medal className="h-4 w-4 text-copper" />
              Trophées de carrière
            </h2>
            <p className="text-xs text-ink-secondary">
              Des paliers exigeants sur l’ensemble de tes sessions — chaque trophée se mérite.
            </p>
          </div>
          <span className="rounded-md border border-copper/45 bg-copper-soft px-2.5 py-1 font-mono-num text-xs font-bold text-copper">
            {unlockedCount} / {achievements.length} débloqués
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="h-2 overflow-hidden rounded-full bg-surface-elevated">
            <div
              className="h-full rounded-full bg-copper transition-all"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>

        {/* Compteurs par rang */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-4">
          {TIERS_ORDER.map((tier) => {
            const items = achievements.filter((a) => a.tier === tier);
            const done = items.filter((a) => a.unlocked).length;
            const style = TIER_STYLES[tier];
            return (
              <div
                key={tier}
                className="flex items-center justify-between bg-canvas px-3 py-2"
              >
                <span className="text-xs font-medium text-ink-secondary">{style.label}</span>
                <span className={`font-mono-num text-xs font-bold ${style.counter}`}>
                  {done}/{items.length}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Filtres par statut / rang */}
      <div className="flex flex-wrap items-center gap-1.5">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setFilter(opt.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              filter === opt.key
                ? 'bg-ink text-canvas font-display font-bold'
                : 'border border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Grille des trophées */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/50 p-8 text-center space-y-1.5">
          <Lock className="mx-auto h-6 w-6 text-ink-muted" />
          <p className="text-sm font-medium text-ink">Aucun trophée débloqué pour l’instant</p>
          <p className="text-xs text-ink-muted">
            Enchaîne les marathons avec ton groupe pour décrocher tes premiers badges Bronze !
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ach) => {
            const style = TIER_STYLES[ach.tier];
            return (
              <div
                key={ach.id}
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  ach.unlocked ? style.border : 'border-hairline bg-surface/65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {ach.unlocked ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-sage" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                      )}
                      <h3 className="truncate text-sm font-bold text-ink">{ach.title}</h3>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">{ach.description}</p>
                  </div>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${style.badge}`}
                  >
                    {style.label}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-mono-num text-ink-secondary">{ach.progressLabel}</span>
                    <span
                      className={`font-mono-num font-bold ${
                        ach.unlocked ? 'text-sage' : 'text-ink-muted'
                      }`}
                    >
                      {ach.progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className={`h-full rounded-full transition-all ${
                        ach.unlocked ? 'bg-sage' : style.bar
                      }`}
                      style={{ width: `${ach.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
