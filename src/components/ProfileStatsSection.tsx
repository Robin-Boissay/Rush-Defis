import { Suspense, lazy, useState } from 'react';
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

const SessionComparator = lazy(() =>
  import('./SessionComparator').then((m) => ({ default: m.SessionComparator })),
);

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
    bar: 'bg-sage',
    badge: 'bg-sage-soft text-sage border-sage/35',
    icon: Dumbbell,
  },
  gaming: {
    bar: 'bg-steel',
    badge: 'bg-steel-soft text-steel border-steel/35',
    icon: Gamepad2,
  },
  fun: {
    bar: 'bg-copper',
    badge: 'bg-copper-soft text-copper border-copper/35',
    icon: Camera,
  },
  other: {
    bar: 'bg-ink-muted',
    badge: 'bg-surface-elevated text-ink-secondary border-hairline-strong',
    icon: Sparkles,
  },
};

const TIER_PILL: Record<AchievementTier, { label: string; className: string; bar: string }> = {
  bronze: {
    label: 'Bronze',
    className: 'border border-copper/30 bg-copper-soft/70 text-copper',
    bar: 'bg-copper',
  },
  silver: {
    label: 'Argent',
    className: 'border border-hairline-strong bg-surface-elevated text-ink',
    bar: 'bg-ink-secondary',
  },
  gold: {
    label: 'Or',
    className: 'border border-copper/45 bg-copper-soft text-copper',
    bar: 'bg-copper',
  },
  diamond: {
    label: 'Diamant',
    className: 'border border-steel/35 bg-steel-soft text-steel',
    bar: 'bg-steel',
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
        <p className="font-mono-num text-xs text-ink-muted">
          {scopedBundles.length} session{scopedBundles.length > 1 ? 's' : ''} analysée
          {scopedBundles.length > 1 ? 's' : ''}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setModeFilter(opt.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                modeFilter === opt.key
                  ? 'bg-ink text-canvas font-display font-bold'
                  : 'border border-hairline bg-surface text-ink-secondary hover:border-hairline-strong hover:text-ink'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {scopedBundles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/50 p-8 text-center space-y-2.5">
          <p className="text-sm font-medium text-ink">
            {bundles.length === 0 ? 'Aucune session enregistrée pour le moment.' : 'Aucune session enregistrée pour ce mode de jeu.'}
          </p>
          <p className="text-xs text-ink-muted">
            {bundles.length === 0 ? 'Crée ta première session ou rejoins tes amis avec un code d’invitation pour démarrer tes statistiques.' : 'Lance un défi dans ce format ou reviens sur « Tous » pour voir l’ensemble de ton bilan.'}
          </p>
          {bundles.length === 0 ? (
            <Link to="/sessions/new" className="mt-1 inline-flex items-center rounded-lg bg-ink px-3.5 py-2 font-display text-xs font-bold text-canvas transition-colors hover:bg-white">
              Créer une session
            </Link>
          ) : modeFilter !== 'all' ? (
            <button type="button" onClick={() => setModeFilter('all')} className="mt-1 inline-flex items-center rounded-lg bg-ink px-3.5 py-2 font-display text-xs font-bold text-canvas transition-colors hover:bg-white cursor-pointer">
              Afficher tous les modes
            </button>
          ) : null}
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
                color: 'text-sage',
              },
              {
                label: 'Heures de rush',
                value: `${stats.totalHoursPlayed}h`,
                sub: 'temps cumulé',
                icon: Clock,
                color: 'text-steel',
              },
              {
                label: 'Répétitions',
                value: stats.totalReps.toLocaleString('fr-FR'),
                sub: 'tous défis confondus',
                icon: Zap,
                color: 'text-copper',
              },
              {
                label: 'Temps chrono',
                value: formatHumanDuration(stats.totalTimerSeconds),
                sub: 'gainage, chaise…',
                icon: Timer,
                color: 'text-steel',
              },
              {
                label: 'Titres MVP',
                value: String(stats.mvpWins),
                sub: 'sessions multi #1',
                icon: Crown,
                color: 'text-copper',
              },
              {
                label: 'Photos souvenirs',
                value: String(stats.totalPhotos),
                sub: 'moments partagés',
                icon: Camera,
                color: 'text-ink-secondary',
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-hairline bg-surface p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                      {kpi.label}
                    </span>
                    <Icon className={`h-4 w-4 shrink-0 ${kpi.color}`} />
                  </div>
                  <p className="mt-2 font-mono-num text-2xl font-bold tracking-tight text-ink">
                    {kpi.value}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">{kpi.sub}</p>
                </div>
              );
            })}
          </div>

          {/* Aperçu rapide des prochains trophées */}
          {modeFilter === 'all' && nextTrophies.length > 0 && (
            <section className="rounded-xl border border-hairline bg-surface p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Medal className="h-4 w-4 text-copper" />
                  <h2 className="font-display text-base font-bold text-ink">
                    Prochains trophées
                  </h2>
                  <span className="rounded-md bg-surface-elevated px-2 py-0.5 font-mono-num text-[11px] font-semibold text-ink-secondary">
                    {unlockedCount}/{achievements.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenTrophies}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary transition-colors hover:text-ink cursor-pointer"
                >
                  Tous les trophées
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-3">
                {nextTrophies.map((ach) => {
                  const tier = TIER_PILL[ach.tier];
                  return (
                    <button
                      key={ach.id}
                      type="button"
                      onClick={onOpenTrophies}
                      className="bg-canvas p-3.5 text-left space-y-2 transition-colors hover:bg-surface-elevated cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-ink">{ach.title}</span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${tier.className}`}
                        >
                          {tier.label}
                        </span>
                      </div>
                      <p className="line-clamp-1 text-[11px] text-ink-muted">{ach.description}</p>
                      <div className="space-y-1">
                        <div className="flex justify-between font-mono-num text-[11px]">
                          <span className="text-ink-secondary">{ach.progressLabel}</span>
                          <span className="font-bold text-ink">{ach.progressPct}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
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
            <h2 className="font-display text-base font-bold text-ink">Records personnels</h2>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="min-w-0 rounded-xl border border-hairline bg-surface p-5 flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-sage/35 bg-sage-soft text-sage">
                  <Award className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Plus grosse série
                  </p>
                  {stats.bestCounterSet ? (
                    <>
                      <p className="mt-1 font-mono-num text-2xl font-bold text-sage">
                        +{stats.bestCounterSet.value.toLocaleString('fr-FR')}{' '}
                        {stats.bestCounterSet.unit}
                      </p>
                      <p className="mt-0.5 text-xs leading-snug text-ink-secondary break-words">
                        Sur <strong className="text-ink">{stats.bestCounterSet.challengeTitle}</strong> ·{' '}
                        {stats.bestCounterSet.sessionTitle}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-sm text-ink-muted">Aucune série enregistrée</p>
                  )}
                </div>
              </div>

              <div className="min-w-0 rounded-xl border border-hairline bg-surface p-5 flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-steel/35 bg-steel-soft text-steel">
                  <Timer className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Plus longue tenue chrono
                  </p>
                  {stats.bestTimerHold ? (
                    <>
                      <p className="mt-1 font-mono-num text-2xl font-bold text-steel">
                        {formatHumanDuration(stats.bestTimerHold.seconds)}
                      </p>
                      <p className="mt-0.5 text-xs leading-snug text-ink-secondary break-words">
                        Sur <strong className="text-ink">{stats.bestTimerHold.challengeTitle}</strong> ·{' '}
                        {stats.bestTimerHold.sessionTitle}
                      </p>
                    </>
                  ) : (
                    <p className="mt-1 text-sm text-ink-muted">Aucun chrono enregistré</p>
                  )}
                </div>
              </div>
            </div>

            {exerciseRecords.length > 0 && (
              <div className="rounded-xl border border-hairline bg-surface p-4 space-y-3">
                <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Meilleure performance par défi
                </p>
                <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-2 lg:grid-cols-3">
                  {exerciseRecords.slice(0, 6).map((rec) => (
                    <div
                      key={rec.key}
                      className="flex items-center justify-between gap-2 bg-canvas px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold capitalize text-ink">
                          {rec.label}
                        </p>
                        <p className="truncate text-[11px] text-ink-muted">{rec.sessionTitle}</p>
                      </div>
                      <span
                        className={`font-mono-num text-sm font-bold shrink-0 ${
                          rec.kind === 'timer' ? 'text-steel' : 'text-sage'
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
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-ink">
                  Cumuls à vie par exercice
                </h2>
                <p className="text-xs text-ink-secondary">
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
                    <p className="py-6 text-center text-xs text-ink-muted">
                      Aucun exercice cumulé pour le moment.
                    </p>
                  );
                }

                return (
                  <div className="space-y-4">
                    {counterTotals.length > 0 && (
                      <div className="space-y-3">
                        {timerTotals.length > 0 && (
                          <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                            Répétitions & compteurs
                          </p>
                        )}
                        {counterTotals.slice(0, 7).map((item) => {
                          const widthPct = Math.max(6, Math.round((item.total / maxCounter) * 100));
                          return (
                            <div key={item.key}>
                              <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                                <span className="truncate font-medium text-ink">
                                  {item.label}
                                  <span className="ml-1.5 text-[10px] font-normal text-ink-muted">
                                    · {item.sessionsCount} session
                                    {item.sessionsCount > 1 ? 's' : ''}
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono-num font-bold text-sage">
                                  {item.total.toLocaleString('fr-FR')}{' '}
                                  <span className="font-normal text-ink-muted">{item.unit}</span>
                                </span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                                <div
                                  className="h-full rounded-full bg-sage"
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
                        <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                          Chronos & tenues
                        </p>
                        {timerTotals.slice(0, 5).map((item) => {
                          const widthPct = Math.max(6, Math.round((item.total / maxTimer) * 100));
                          return (
                            <div key={item.key}>
                              <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                                <span className="truncate font-medium text-ink">
                                  {item.label}
                                  <span className="ml-1.5 text-[10px] font-normal text-ink-muted">
                                    · {item.sessionsCount} session
                                    {item.sessionsCount > 1 ? 's' : ''}
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono-num font-bold text-steel">
                                  {formatHumanDuration(item.total)}
                                </span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                                <div
                                  className="h-full rounded-full bg-steel"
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

            <section className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-bold text-ink">
                  Profil de joueur
                </h2>
                <p className="text-xs text-ink-secondary">
                  Répartition de ton activité entre sport, gaming et moments fun
                </p>
              </div>

              {categoryBreakdown.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-muted">
                  Enregistre quelques défis pour révéler ton profil.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-elevated">
                    {categoryBreakdown.map((item) => (
                      <div
                        key={item.category}
                        className={CATEGORY_META[item.category].bar}
                        style={{ width: `${Math.max(4, item.pct)}%` }}
                        title={`${item.label} : ${item.pct}%`}
                      />
                    ))}
                  </div>

                  <div className="divide-y divide-hairline border-t border-hairline">
                    {categoryBreakdown.map((item) => {
                      const meta = CATEGORY_META[item.category];
                      const Icon = meta.icon;
                      return (
                        <div
                          key={item.category}
                          className="flex items-center justify-between gap-3 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.badge}`}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-ink">{item.label}</p>
                              <p className="text-[11px] text-ink-muted">
                                {item.actions} entrée{item.actions > 1 ? 's' : ''} validée
                                {item.actions > 1 ? 's' : ''}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono-num text-sm font-bold text-ink">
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
          <section className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                <Users className="h-4 w-4 text-sage" />
                Face-à-face avec tes amis
              </h2>
              <p className="text-xs text-ink-secondary">
                Tes partenaires habituels et votre duel cumulé de points et répétitions.
              </p>
            </div>

            {stats.friendStats.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted">
                Invite des amis dans une session pour débloquer les duels !
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline md:grid-cols-2">
                {stats.friendStats.map((fs) => {
                  const totalPts = Math.max(1, fs.myPointsTotal + fs.friendPointsTotal);
                  const mySharePct = Math.round((fs.myPointsTotal / totalPts) * 100);
                  const diffPts = fs.myPointsTotal - fs.friendPointsTotal;
                  const friendShort = fs.friend.display_name.split(' ')[0];
                  const canViewFriendProfile = Boolean(acceptedFriendIds?.has(fs.friend.id));

                  return (
                    <div
                      key={fs.friend.id}
                      className="min-w-0 bg-canvas p-4 space-y-3"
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
                              <p className="flex items-center gap-1 truncate font-display text-sm font-bold text-ink transition-colors group-hover:text-copper">
                                <span className="truncate">{fs.friend.display_name}</span>
                                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                              </p>
                              <p className="truncate text-xs text-ink-muted">
                                {fs.sessionsTogether} session{fs.sessionsTogether > 1 ? 's' : ''} ·{' '}
                                {formatShortDate(fs.lastPlayedAt)}
                              </p>
                            </div>
                          </Link>
                        ) : (
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={fs.friend.display_name} src={fs.friend.avatar_url} />
                            <div className="min-w-0">
                              <p className="truncate font-display text-sm font-bold text-ink">
                                {fs.friend.display_name}
                              </p>
                              <p className="truncate text-xs text-ink-muted">
                                {fs.sessionsTogether} session{fs.sessionsTogether > 1 ? 's' : ''} ·{' '}
                                {formatShortDate(fs.lastPlayedAt)}
                              </p>
                            </div>
                          </div>
                        )}

                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono-num text-[11px] font-bold shrink-0 ${
                            diffPts > 0
                              ? 'border-sage/35 bg-sage-soft text-sage'
                              : diffPts < 0
                                ? 'border-coral/35 bg-coral-soft text-coral'
                                : 'border-hairline bg-surface-elevated text-ink-secondary'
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
                          <span className="font-mono-num text-sage">
                            Toi : {fs.myPointsTotal} pts ({fs.myRepsTotal} reps)
                          </span>
                          <span className="font-mono-num text-steel">
                            {friendShort} : {fs.friendPointsTotal} pts ({fs.friendRepsTotal} reps)
                          </span>
                        </div>
                        <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                          <div className="bg-sage" style={{ width: `${mySharePct}%` }} />
                          <div className="flex-1 bg-steel" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Comparateur de sessions côte à côte */}
          {scopedBundles.length >= 2 && (
            <Suspense
              fallback={
                <div className="rounded-xl border border-hairline bg-surface p-6 text-center text-xs text-ink-secondary">
                  Chargement du comparateur de sessions…
                </div>
              }
            >
              <SessionComparator bundles={scopedBundles} />
            </Suspense>
          )}
        </>
      )}
    </div>
  );
}
