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
    border: 'border-amber-700/50 bg-amber-950/20',
    badge: 'bg-amber-700/25 text-amber-300',
    bar: 'bg-amber-500',
    counter: 'text-amber-400',
  },
  silver: {
    label: 'Argent',
    border: 'border-zinc-500/45 bg-zinc-800/30',
    badge: 'bg-zinc-700/50 text-zinc-200',
    bar: 'bg-zinc-300',
    counter: 'text-zinc-200',
  },
  gold: {
    label: 'Or',
    border: 'border-amber-400/50 bg-amber-500/10',
    badge: 'bg-amber-400/20 text-amber-300',
    bar: 'bg-amber-400',
    counter: 'text-amber-300',
  },
  diamond: {
    label: 'Diamant',
    border: 'border-sky-400/50 bg-sky-500/10',
    badge: 'bg-sky-400/20 text-sky-300',
    bar: 'bg-sky-400',
    counter: 'text-sky-300',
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
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-100">
              <Medal className="h-4 w-4 text-amber-400" />
              Trophées de carrière
            </h2>
            <p className="text-xs text-zinc-400">
              Des paliers exigeants sur l’ensemble de tes sessions — chaque trophée se mérite.
            </p>
          </div>
          <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 font-mono-num text-xs font-bold text-amber-300">
            {unlockedCount} / {achievements.length} débloqués
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-sky-400 transition-all"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>

        {/* Compteurs par rang */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {TIERS_ORDER.map((tier) => {
            const items = achievements.filter((a) => a.tier === tier);
            const done = items.filter((a) => a.unlocked).length;
            const style = TIER_STYLES[tier];
            return (
              <div
                key={tier}
                className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2"
              >
                <span className="text-xs font-medium text-zinc-400">{style.label}</span>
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
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              filter === opt.key
                ? 'bg-zinc-100 text-zinc-950'
                : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Grille des trophées */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/35 p-8 text-center space-y-1.5">
          <Lock className="mx-auto h-6 w-6 text-zinc-600" />
          <p className="text-sm font-medium text-zinc-300">Aucun trophée débloqué pour l’instant</p>
          <p className="text-xs text-zinc-500">
            Enchaîne les marathons avec ton groupe pour décrocher tes premiers badges Bronze !
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((ach) => {
            const style = TIER_STYLES[ach.tier];
            return (
              <div
                key={ach.id}
                className={`rounded-2xl border p-4 space-y-3 transition-all ${
                  ach.unlocked ? style.border : 'border-zinc-800/80 bg-zinc-900/45'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {ach.unlocked ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      )}
                      <h3 className="truncate text-sm font-bold text-zinc-100">{ach.title}</h3>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{ach.description}</p>
                  </div>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${style.badge}`}
                  >
                    {style.label}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px]">
                    <span className="font-mono-num text-zinc-400">{ach.progressLabel}</span>
                    <span
                      className={`font-mono-num font-bold ${
                        ach.unlocked ? 'text-emerald-400' : 'text-zinc-500'
                      }`}
                    >
                      {ach.progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        ach.unlocked ? 'bg-emerald-400' : style.bar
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
