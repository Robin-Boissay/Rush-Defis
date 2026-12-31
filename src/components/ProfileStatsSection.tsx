import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Camera,
  ChevronRight,
  Clock,
  Crown,
  Dumbbell,
  Flame,
  Gamepad2,
  Medal,
  Sparkles,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import type { Challenge, SessionBundle, SessionMode } from '../types';
import { computeGlobalStats } from '../lib/stats';
import {
  computeCategoryBreakdown,
  computePersonalRecordsByExercise,
  type AchievementTier,
  type CareerAchievement,
} from '../lib/achievements';
import { formatHumanDuration, formatShortDate } from '../lib/format';
import { Avatar } from './Avatar';
import { SessionComparator } from './SessionComparator';

interface ProfileStatsSectionProps {
  userId: string;
  bundles: SessionBundle[];
  achievements: CareerAchievement[];
  acceptedFriendIds?: Set<string>;
  onOpenTrophies: () => void;
}

const MODE_OPTIONS: { key: 'all' | SessionMode; label: string }[] = [
  { key: 'all', label: 'Tous' },
  { key: 'coop', label: 'Coop' },
  { key: 'competitive_solo', label: 'Solo' },
  { key: 'competitive_teams', label: 'Équipes' },
];

const CATEGORY_META: Record<
  Challenge['category'],
  { bar: string; badge: string; icon: typeof Dumbbell }
> = {
  sport: {
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    icon: Dumbbell,
  },
  gaming: {
    bar: 'bg-indigo-500',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/25',
    icon: Gamepad2,
  },
  fun: {
    bar: 'bg-amber-400',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/25',
    icon: Camera,
  },
  other: {
    bar: 'bg-zinc-400',
    badge: 'bg-zinc-700/40 text-zinc-300 border-zinc-700',
    icon: Sparkles,
  },
};

const TIER_PILL: Record<AchievementTier, { label: string; className: string; bar: string }> = {
  bronze: {
    label: 'Bronze',
    className: 'bg-amber-700/25 text-amber-300',
    bar: 'bg-amber-500',
  },
  silver: {
    label: 'Argent',
    className: 'bg-zinc-700/60 text-zinc-200',
    bar: 'bg-zinc-300',
  },
  gold: {
    label: 'Or',
    className: 'bg-amber-400/20 text-amber-300',
    bar: 'bg-amber-400',
  },
  diamond: {
    label: 'Diamant',
    className: 'bg-sky-400/20 text-sky-300',
    bar: 'bg-sky-400',
  },
};

export function ProfileStatsSection({
  userId,
  bundles,
  achievements,
  acceptedFriendIds,
  onOpenTrophies,
}: ProfileStatsSectionProps) {
  const [modeFilter, setModeFilter] = useState<'all' | SessionMode>('all');

  const scopedBundles =
    modeFilter === 'all' ? bundles : bundles.filter((b) => b.session.mode === modeFilter);

  const stats = computeGlobalStats(userId, scopedBundles);
  const exerciseRecords = computePersonalRecordsByExercise(userId, scopedBundles);
  const categoryBreakdown = computeCategoryBreakdown(userId, scopedBundles);

  // 3 prochains trophées les plus proches d'être débloqués
  const nextTrophies = [...achievements]
    .filter((a) => !a.unlocked)
    .sort((a, b) => b.progressPct - a.progressPct)
    .slice(0, 3);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-6">
      {/* Filtre par mode de jeu */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-zinc-400">
          {scopedBundles.length} session{scopedBundles.length > 1 ? 's' : ''} analysée
          {scopedBundles.length > 1 ? 's' : ''}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setModeFilter(opt.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                modeFilter === opt.key
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {scopedBundles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/35 p-8 text-center space-y-2.5">
          <p className="text-sm font-medium text-zinc-200">
            Aucune session enregistrée pour ce mode de jeu.
          </p>
          <p className="text-xs text-zinc-500">
            Lance un défi dans ce format ou reviens sur « Tous » pour voir l’ensemble de ton bilan.
          </p>
          {modeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setModeFilter('all')}
              className="mt-1 inline-flex items-center rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 cursor-pointer"
            >
              Afficher tous les modes
            </button>
          )}
        </div>
      ) : (
        <>
          {/* KPIs essentiels */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              {
                label: 'Sessions jouées',
                value: String(stats.totalSessions),
                sub: `${stats.completedSessions} terminée${stats.completedSessions > 1 ? 's' : ''}`,
                icon: Flame,
                color: 'text-emerald-400',
              },
              {
                label: 'Heures de rush',
                value: `${stats.totalHoursPlayed}h`,
                sub: 'temps cumulé',
                icon: Clock,
                color: 'text-indigo-300',
              },
              {
                label: 'Répétitions',
                value: stats.totalReps.toLocaleString('fr-FR'),
                sub: 'tous défis confondus',
                icon: Zap,
                color: 'text-amber-300',
              },
              {
                label: 'Temps chrono',
                value: formatHumanDuration(stats.totalTimerSeconds),
                sub: 'gainage, chaise…',
                icon: Timer,
                color: 'text-sky-300',
              },
              {
                label: 'Titres MVP',
                value: String(stats.mvpWins),
                sub: 'sessions multi #1',
                icon: Crown,
                color: 'text-amber-400',
              },
              {
                label: 'Photos souvenirs',
                value: String(stats.totalPhotos),
                sub: 'moments partagés',
                icon: Camera,
                color: 'text-rose-300',
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-zinc-400">{kpi.label}</span>
                    <Icon className={`h-4 w-4 shrink-0 ${kpi.color}`} />
                  </div>
                  <p className="mt-2 font-mono-num text-2xl font-bold tracking-tight text-zinc-100">
                    {kpi.value}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">{kpi.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Aperçu rapide des prochains trophées */}
          {modeFilter === 'all' && nextTrophies.length > 0 && (
            <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Medal className="h-4 w-4 text-amber-400" />
                  <h2 className="font-display text-base font-bold text-zinc-100">
                    Prochains trophées
                  </h2>
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono-num text-[11px] font-semibold text-zinc-300">
                    {unlockedCount}/{achievements.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenTrophies}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  Tous les trophées
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {nextTrophies.map((ach) => {
                  const tier = TIER_PILL[ach.tier];
                  return (
                    <button
                      key={ach.id}
                      type="button"
                      onClick={onOpenTrophies}
                      className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-left space-y-2 hover:border-zinc-700 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-zinc-100">{ach.title}</span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${tier.className}`}
                        >
                          {tier.label}
                        </span>
                      </div>
                      <p className="line-clamp-1 text-[11px] text-zinc-500">{ach.description}</p>
                      <div className="space-y-1">
                        <div className="flex justify-between font-mono-num text-[11px]">
                          <span className="text-zinc-400">{ach.progressLabel}</span>
                          <span className="font-bold text-zinc-300">{ach.progressPct}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className={`h-full rounded-full ${tier.bar}`}
                            style={{ width: `${ach.progressPct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Records personnels */}
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold text-zinc-100">Records personnels</h2>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="min-w-0 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-5 flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                  <Award className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Plus grosse série
                  </p>
                  {stats.bestCounterSet ? (
                    <>
                      <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-400">
                        +{stats.bestCounterSet.value.toLocaleString('fr-FR')}{' '}
                        {stats.bestCounterSet.unit}
                      </p>
                      <p className="mt-0.5 text-xs leading-snug text-zinc-400 break-words">
                        Sur <strong>{stats.bestCounterSet.challengeTitle}</strong> ·{' '}
                        {stats.bestCounterSet.sessionTitle}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-sm text-zinc-500">Aucune série enregistrée</p>
                  )}
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-5 flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
                  <Timer className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Plus longue tenue chrono
                  </p>
                  {stats.bestTimerHold ? (
                    <>
                      <p className="mt-1 font-mono-num text-2xl font-bold text-sky-300">
                        {formatHumanDuration(stats.bestTimerHold.seconds)}
                      </p>
                      <p className="mt-0.5 text-xs leading-snug text-zinc-400 break-words">
                        Sur <strong>{stats.bestTimerHold.challengeTitle}</strong> ·{' '}
                        {stats.bestTimerHold.sessionTitle}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-sm text-zinc-500">Aucun chrono enregistré</p>
                  )}
                </div>
              </div>
            </div>

            {exerciseRecords.length > 0 && (
              <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Meilleure performance par défi
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {exerciseRecords.slice(0, 6).map((rec) => (
                    <div
                      key={rec.key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold capitalize text-zinc-200">
                          {rec.label}
                        </p>
                        <p className="truncate text-[11px] text-zinc-500">{rec.sessionTitle}</p>
                      </div>
                      <span
                        className={`font-mono-num text-sm font-bold shrink-0 ${
                          rec.kind === 'timer' ? 'text-sky-300' : 'text-emerald-400'
                        }`}
                      >
                        {rec.kind === 'timer'
                          ? formatHumanDuration(rec.bestValue)
                          : `+${rec.bestValue.toLocaleString('fr-FR')}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Cumuls à vie par exercice + Répartition par catégorie */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-zinc-100">
                  Cumuls à vie par exercice
                </h2>
                <p className="text-xs text-zinc-400">
                  Ton total personnel regroupé par exercice canonique (sans doublons d’orthographe)
                </p>
              </div>

              {(() => {
                const counterTotals = stats.totalsByExercise.filter((e) => e.kind === 'counter');
                const timerTotals = stats.totalsByExercise.filter((e) => e.kind === 'timer');
                const maxCounter = counterTotals[0]?.total || 1;
                const maxTimer = timerTotals[0]?.total || 1;

                if (stats.totalsByExercise.length === 0) {
                  return (
                    <p className="py-6 text-center text-xs text-zinc-500">
                      Aucun exercice cumulé pour le moment.
                    </p>
                  );
                }

                return (
                  <div className="space-y-4">
                    {counterTotals.length > 0 && (
                      <div className="space-y-3">
                        {timerTotals.length > 0 && (
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            Répétitions & compteurs
                          </p>
                        )}
                        {counterTotals.slice(0, 7).map((item) => {
                          const widthPct = Math.max(6, Math.round((item.total / maxCounter) * 100));
                          return (
                            <div key={item.key}>
                              <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                                <span className="truncate font-medium text-zinc-200">
                                  {item.label}
                                  <span className="ml-1.5 text-[10px] font-normal text-zinc-500">
                                    · {item.sessionsCount} session
                                    {item.sessionsCount > 1 ? 's' : ''}
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono-num font-bold text-emerald-400">
                                  {item.total.toLocaleString('fr-FR')}{' '}
                                  <span className="font-normal text-zinc-500">{item.unit}</span>
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                                <div
                                  className="h-full rounded-full bg-emerald-500"
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {timerTotals.length > 0 && (
                      <div className="space-y-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                          Chronos & tenues
                        </p>
                        {timerTotals.slice(0, 5).map((item) => {
                          const widthPct = Math.max(6, Math.round((item.total / maxTimer) * 100));
                          return (
                            <div key={item.key}>
                              <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                                <span className="truncate font-medium text-zinc-200">
                                  {item.label}
                                  <span className="ml-1.5 text-[10px] font-normal text-zinc-500">
                                    · {item.sessionsCount} session
                                    {item.sessionsCount > 1 ? 's' : ''}
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono-num font-bold text-sky-400">
                                  {formatHumanDuration(item.total)}
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                                <div
                                  className="h-full rounded-full bg-sky-500"
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>

            <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-zinc-100">
                  Profil de joueur
                </h2>
                <p className="text-xs text-zinc-400">
                  Répartition de ton activité entre sport, gaming et moments fun
                </p>
              </div>

              {categoryBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  Enregistre quelques défis pour révéler ton profil.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex h-3 overflow-hidden rounded-full bg-zinc-800">
                    {categoryBreakdown.map((item) => (
                      <div
                        key={item.category}
                        className={CATEGORY_META[item.category].bar}
                        style={{ width: `${Math.max(4, item.pct)}%` }}
                        title={`${item.label} : ${item.pct}%`}
                      />
                    ))}
                  </div>

                  <div className="space-y-2.5">
                    {categoryBreakdown.map((item) => {
                      const meta = CATEGORY_META[item.category];
                      const Icon = meta.icon;
                      return (
                        <div
                          key={item.category}
                          className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-950/65 px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.badge}`}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-zinc-100">{item.label}</p>
                              <p className="text-[11px] text-zinc-500">
                                {item.actions} entrée{item.actions > 1 ? 's' : ''} validée
                                {item.actions > 1 ? 's' : ''}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono-num text-sm font-bold text-zinc-200">
                            {item.pct}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Statistiques avec tes amis (Duo & Face-à-Face) */}
          <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-100">
                <Users className="h-4 w-4 text-emerald-400" />
                Face-à-face avec tes amis
              </h2>
              <p className="text-xs text-zinc-400">
                Tes partenaires habituels et votre duel cumulé de points et répétitions.
              </p>
            </div>

            {stats.friendStats.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                Invite des amis dans une session pour débloquer les duels !
              </p>
            ) : (
              <div className="grid gap-3.5 md:grid-cols-2">
                {stats.friendStats.map((fs) => {
                  const totalPts = Math.max(1, fs.myPointsTotal + fs.friendPointsTotal);
                  const mySharePct = Math.round((fs.myPointsTotal / totalPts) * 100);
                  const diffPts = fs.myPointsTotal - fs.friendPointsTotal;
                  const friendShort = fs.friend.display_name.split(' ')[0];
                  const canViewFriendProfile = Boolean(acceptedFriendIds?.has(fs.friend.id));

                  return (
                    <div
                      key={fs.friend.id}
                      className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3 min-w-0">
                        {canViewFriendProfile ? (
                          <Link
                            to={`/friends/${fs.friend.id}`}
                            className="group flex items-center gap-3 min-w-0 hover:opacity-95 transition-opacity"
                            title={`Voir le profil de ${fs.friend.display_name}`}
                          >
                            <Avatar name={fs.friend.display_name} src={fs.friend.avatar_url} />
                            <div className="min-w-0">
                              <p className="flex items-center gap-1 truncate font-semibold text-zinc-100 group-hover:text-emerald-300 transition-colors">
                                <span className="truncate">{fs.friend.display_name}</span>
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 group-hover:text-emerald-400 transition-colors" />
                              </p>
                              <p className="truncate text-xs text-zinc-500">
                                {fs.sessionsTogether} session{fs.sessionsTogether > 1 ? 's' : ''} ·{' '}
                                {formatShortDate(fs.lastPlayedAt)}
                              </p>
                            </div>
                          </Link>
                        ) : (
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={fs.friend.display_name} src={fs.friend.avatar_url} />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-zinc-100">
                                {fs.friend.display_name}
                              </p>
                              <p className="truncate text-xs text-zinc-500">
                                {fs.sessionsTogether} session{fs.sessionsTogether > 1 ? 's' : ''} ·{' '}
                                {formatShortDate(fs.lastPlayedAt)}
                              </p>
                            </div>
                          </div>
                        )}

                        <span
                          className={`rounded-full px-2.5 py-1 font-mono-num text-[11px] font-bold shrink-0 ${
                            diffPts > 0
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : diffPts < 0
                                ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                                : 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                          }`}
                        >
                          {diffPts > 0
                            ? `+${diffPts} pts`
                            : diffPts < 0
                              ? `${diffPts} pts`
                              : 'Égalité'}
                        </span>
                      </div>

                      {/* Duel de points & répétitions */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[11px]">
                          <span className="font-mono-num text-emerald-400">
                            Toi : {fs.myPointsTotal} pts ({fs.myRepsTotal} reps)
                          </span>
                          <span className="font-mono-num text-indigo-300">
                            {friendShort} : {fs.friendPointsTotal} pts ({fs.friendRepsTotal} reps)
                          </span>
                        </div>
                        <div className="flex h-2 overflow-hidden rounded-full bg-zinc-800">
                          <div className="bg-emerald-500" style={{ width: `${mySharePct}%` }} />
                          <div className="flex-1 bg-indigo-500" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Comparateur de sessions côte à côte */}
          <SessionComparator bundles={scopedBundles} />
        </>
      )}
    </div>
  );
}
