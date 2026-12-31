import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Lock,
  Medal,
  Timer,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { SessionBundle, SessionMode } from '../types';
import { computeGlobalStats, computeStandings } from '../lib/stats';
import {
  computeCareerAchievements,
  computeCategoryBreakdown,
  computePersonalRecordsByExercise,
  type AchievementTier,
} from '../lib/achievements';
import { formatHumanDuration, formatShortDate } from '../lib/format';
import { Avatar } from '../components/Avatar';
import { SessionComparator } from '../components/SessionComparator';

const TIER_STYLES: Record<
  AchievementTier,
  { label: string; border: string; badge: string; bar: string }
> = {
  bronze: {
    label: 'Bronze',
    border: 'border-amber-700/50 bg-amber-950/20',
    badge: 'bg-amber-700/25 text-amber-300',
    bar: 'bg-amber-500',
  },
  silver: {
    label: 'Argent',
    border: 'border-zinc-500/45 bg-zinc-800/30',
    badge: 'bg-zinc-700/50 text-zinc-200',
    bar: 'bg-zinc-300',
  },
  gold: {
    label: 'Or',
    border: 'border-amber-400/50 bg-amber-500/10',
    badge: 'bg-amber-400/20 text-amber-300',
    bar: 'bg-amber-400',
  },
  diamond: {
    label: 'Diamant',
    border: 'border-sky-400/50 bg-sky-500/10',
    badge: 'bg-sky-400/20 text-sky-300',
    bar: 'bg-sky-400',
  },
};

const CATEGORY_BAR_COLORS: Record<string, string> = {
  sport: 'bg-emerald-500',
  gaming: 'bg-indigo-500',
  fun: 'bg-amber-400',
  other: 'bg-zinc-400',
};

export function StatsPage() {
  const { profile } = useAuth();
  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [acceptedFriendIds, setAcceptedFriendIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [modeFilter, setModeFilter] = useState<'all' | SessionMode>('all');

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const [list, friendships] = await Promise.all([
        dataService.listMySessions(profile.id),
        dataService.listFriendships(profile.id).catch(() => []),
      ]);
      setBundles(list);
      const accepted = new Set<string>();
      for (const f of friendships) {
        if (f.status !== 'accepted') continue;
        const otherId = f.requester_id === profile.id ? f.addressee_id : f.requester_id;
        accepted.add(otherId);
      }
      setAcceptedFriendIds(accepted);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!profile) return null;

  if (loading) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-center text-sm text-zinc-500">
        Calcul de tes statistiques...
      </div>
    );
  }

  const scopedBundles =
    modeFilter === 'all' ? bundles : bundles.filter((b) => b.session.mode === modeFilter);

  const stats = computeGlobalStats(profile.id, scopedBundles);
  // Les trophées de carrière portent toujours sur l'ensemble des sessions du joueur
  const achievements = computeCareerAchievements(profile.id, bundles);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const exerciseRecords = computePersonalRecordsByExercise(profile.id, scopedBundles);
  const categoryBreakdown = computeCategoryBreakdown(profile.id, scopedBundles);

  const sessionTimeline = [...scopedBundles]
    .reverse()
    .map((b) => ({
      name: b.session.title.length > 16 ? `${b.session.title.slice(0, 15)}…` : b.session.title,
      completion: computeStandings(b).overallCompletionPct,
      participants: b.participants.length,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-100">Statistiques & Records</h1>
          <p className="text-sm text-zinc-400">
            Tes cumuls à vie, tes trophées de carrière, tes records personnels et tes duels amis.
          </p>
        </div>

        {/* Filtre par mode */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: 'Tous' },
              { key: 'coop', label: 'Coop' },
              { key: 'competitive_solo', label: 'Solo' },
              { key: 'competitive_teams', label: 'Équipes' },
            ] as const
          ).map((opt) => (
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

      {/* KPIs Globaux */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Sessions', value: String(stats.totalSessions), icon: Trophy, color: 'text-amber-300' },
          { label: 'Complétion moy.', value: `${stats.avgCompletionPct}%`, icon: Flame, color: 'text-emerald-400' },
          { label: 'Heures de rush', value: `${stats.totalHoursPlayed}h`, icon: Clock, color: 'text-indigo-300' },
          { label: 'Gainage/Chaise', value: formatHumanDuration(stats.totalTimerSeconds), icon: Timer, color: 'text-sky-300' },
          { label: 'Actions loggées', value: String(stats.totalActions), icon: Zap, color: 'text-violet-300' },
          { label: 'Photos postées', value: String(stats.totalPhotos), icon: Camera, color: 'text-rose-300' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4">
              <Icon className={`h-4 w-4 ${kpi.color}`} />
              <p className="mt-2 font-mono-num text-xl font-bold text-zinc-100">{kpi.value}</p>
              <p className="text-[11px] text-zinc-500">{kpi.label}</p>
            </div>
          );
        })}
      </div>

      {/* Records personnels */}
      <section className="space-y-3">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-5 flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Record — Plus grosse série
              </p>
              {stats.bestCounterSet ? (
                <>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-400">
                    +{stats.bestCounterSet.value} {stats.bestCounterSet.unit}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Sur <strong>{stats.bestCounterSet.challengeTitle}</strong> ({stats.bestCounterSet.sessionTitle})
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-zinc-500">Aucune série enregistrée</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-5 flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
              <Timer className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Record — Plus longue tenue chrono
              </p>
              {stats.bestTimerHold ? (
                <>
                  <p className="mt-1 font-mono-num text-2xl font-bold text-sky-300">
                    {formatHumanDuration(stats.bestTimerHold.seconds)}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Sur <strong>{stats.bestTimerHold.challengeTitle}</strong> ({stats.bestTimerHold.sessionTitle})
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-zinc-500">Aucun chrono enregistré</p>
              )}
            </div>
          </div>
        </div>

        {/* Records personnels détaillés par exercice */}
        {exerciseRecords.length > 0 && (
          <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Meilleure série par exercice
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
                      : `+${rec.bestValue}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Trophées & Succès de carrière */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-100">
              <Medal className="h-4 w-4 text-amber-400" />
              Trophées de carrière
            </h2>
            <p className="text-xs text-zinc-400">
              Débloque des badges au fil de tes sessions et records.
            </p>
          </div>
          <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 font-mono-num text-xs font-bold text-amber-300">
            {unlockedCount} / {achievements.length} débloqués
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {achievements.map((ach) => {
            const style = TIER_STYLES[ach.tier];
            return (
              <div
                key={ach.id}
                className={`rounded-xl border p-3.5 space-y-2.5 transition-all ${
                  ach.unlocked
                    ? style.border
                    : 'border-zinc-800/80 bg-zinc-950/60 opacity-80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {ach.unlocked ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                      )}
                      <h3 className="truncate text-sm font-bold text-zinc-100">{ach.title}</h3>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">{ach.description}</p>
                  </div>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider shrink-0 ${style.badge}`}
                  >
                    {style.label}
                  </span>
                </div>

                <div className="space-y-1">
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
      </section>

      {/* Cumuls à vie + Graphique progression sessions */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Totaux par exercice canonique (dédoublonnés) */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-zinc-100">
              Cumuls à vie par exercice
            </h2>
            <p className="text-xs text-zinc-400">
              Total personnel consolidé par exercice (répétitions &amp; chronos)
            </p>
          </div>

          {stats.totalsByExercise.length === 0 ? (
            <p className="py-4 text-center text-xs text-zinc-500">
              Aucun exercice enregistré pour le moment.
            </p>
          ) : (() => {
            const counterTotals = stats.totalsByExercise.filter((e) => e.kind === 'counter');
            const timerTotals = stats.totalsByExercise.filter((e) => e.kind === 'timer');
            const maxCounter = counterTotals[0]?.total || 1;
            const maxTimer = timerTotals[0]?.total || 1;

            return (
              <div className="space-y-4">
                {counterTotals.length > 0 && (
                  <div className="space-y-3">
                    {timerTotals.length > 0 && (
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Répétitions &amp; compteurs
                      </p>
                    )}
                    {counterTotals.slice(0, 8).map((item) => {
                      const widthPct = Math.max(6, Math.round((item.total / maxCounter) * 100));
                      const showUnit =
                        item.unit &&
                        item.unit.toLowerCase() !== item.label.toLowerCase();
                      return (
                        <div key={item.key}>
                          <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                            <span className="truncate font-medium text-zinc-200">
                              {item.label}
                              <span className="ml-1.5 text-[10px] font-normal text-zinc-500">
                                {item.sessionsCount} session{item.sessionsCount > 1 ? 's' : ''}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono-num font-bold text-emerald-400">
                              {item.total.toLocaleString('fr-FR')}
                              {showUnit ? ` ${item.unit}` : ''}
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
                  <div
                    className={`space-y-3 ${
                      counterTotals.length > 0 ? 'border-t border-zinc-800/70 pt-3.5' : ''
                    }`}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Chronos &amp; tenues
                    </p>
                    {timerTotals.slice(0, 6).map((item) => {
                      const widthPct = Math.max(6, Math.round((item.total / maxTimer) * 100));
                      return (
                        <div key={item.key}>
                          <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                            <span className="truncate font-medium text-zinc-200">
                              {item.label}
                              <span className="ml-1.5 text-[10px] font-normal text-zinc-500">
                                {item.sessionsCount} session{item.sessionsCount > 1 ? 's' : ''}
                              </span>
                            </span>
                            <span className="shrink-0 font-mono-num font-bold text-sky-300">
                              {formatHumanDuration(item.total)}
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                            <div
                              className="h-full rounded-full bg-sky-400"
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

          {/* Répartition des actions par catégorie */}
          {categoryBreakdown.length > 0 && (
            <div className="border-t border-zinc-800/80 pt-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Répartition de tes actions
              </p>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-zinc-800">
                {categoryBreakdown.map((item) => (
                  <div
                    key={item.category}
                    className={CATEGORY_BAR_COLORS[item.category] || 'bg-zinc-500'}
                    style={{ width: `${Math.max(4, item.pct)}%` }}
                    title={`${item.label} : ${item.actions} actions (${item.pct}%)`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-zinc-400">
                {categoryBreakdown.map((item) => (
                  <span key={item.category} className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${CATEGORY_BAR_COLORS[item.category] || 'bg-zinc-500'}`}
                    />
                    {item.label} <strong className="font-mono-num text-zinc-200">{item.pct}%</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Taux de complétion par session */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5">
          <h2 className="font-display text-base font-bold text-zinc-100">
            Complétion par session (%)
          </h2>
          <p className="text-xs text-zinc-400">Évolution de la réussite du groupe au fil du temps</p>

          {sessionTimeline.length === 0 ? (
            <p className="mt-6 text-center text-xs text-zinc-500">
              Aucune session pour ce mode de jeu.
            </p>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sessionTimeline} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis dataKey="name" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#18181b',
                      borderColor: '#27272a',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#f4f4f5',
                    }}
                  />
                  <Bar dataKey="completion" name="Complétion %" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Comparateur de sessions côte à côte */}
      <SessionComparator bundles={bundles} />

      {/* Statistiques "Avec mes amis" (Duo / Face-à-face) */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-zinc-100">
              <Users className="h-4 w-4 text-emerald-400" />
              Statistiques avec tes amis (Duo & Face-à-Face)
            </h2>
            <p className="text-xs text-zinc-400">
              Avec qui tu joues le plus, votre réussite commune et votre duel de points/répétitions.
            </p>
          </div>
        </div>

        {stats.friendStats.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">
            Invite des amis dans une session pour débloquer les statistiques en duo !
          </p>
        ) : (
          <div className="grid gap-3.5 md:grid-cols-2">
            {stats.friendStats.map((fs) => {
              const totalPts = Math.max(1, fs.myPointsTotal + fs.friendPointsTotal);
              const mySharePct = Math.round((fs.myPointsTotal / totalPts) * 100);
              const isAcceptedFriend = acceptedFriendIds.has(fs.friend.id);
              return (
                <div
                  key={fs.friend.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    {isAcceptedFriend ? (
                      <Link
                        to={`/friends/${encodeURIComponent(fs.friend.id)}`}
                        className="group flex items-center gap-3 min-w-0 flex-1"
                      >
                        <Avatar name={fs.friend.display_name} src={fs.friend.avatar_url} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-100 group-hover:text-emerald-300 transition-colors">
                            {fs.friend.display_name}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {fs.sessionsTogether} session{fs.sessionsTogether > 1 ? 's' : ''} ensemble · Dernière :{' '}
                            {formatShortDate(fs.lastPlayedAt)}
                          </p>
                        </div>
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={fs.friend.display_name} src={fs.friend.avatar_url} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-100">{fs.friend.display_name}</p>
                          <p className="text-xs text-zinc-500">
                            {fs.sessionsTogether} session{fs.sessionsTogether > 1 ? 's' : ''} ensemble · Dernière :{' '}
                            {formatShortDate(fs.lastPlayedAt)}
                          </p>
                        </div>
                      </div>
                    )}
                    <div className="text-right shrink-0">
                      <p className="font-mono-num text-sm font-bold text-emerald-400">
                        {fs.avgCompletionTogether}%
                      </p>
                      <p className="text-[10px] text-zinc-500">réussite duo</p>
                    </div>
                  </div>

                  {/* Face-à-face points */}
                  <div className="space-y-1">
                    <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-[11px]">
                      <span className="text-emerald-400 font-mono-num">
                        Toi : {fs.myPointsTotal} pts ({fs.myRepsTotal} reps)
                      </span>
                      <span className="text-indigo-300 font-mono-num">
                        {fs.friend.display_name.split(' ')[0]} : {fs.friendPointsTotal} pts ({fs.friendRepsTotal} reps)
                      </span>
                    </div>
                    <div className="flex h-2 overflow-hidden rounded-full bg-zinc-800">
                      <div className="bg-emerald-500" style={{ width: `${mySharePct}%` }} />
                      <div className="bg-indigo-500 flex-1" />
                    </div>
                  </div>

                  {isAcceptedFriend && (
                    <Link
                      to={`/friends/${encodeURIComponent(fs.friend.id)}`}
                      className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-900/60 px-3 py-1.5 text-[11px] font-medium text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors"
                    >
                      <span>Voir le profil de {fs.friend.display_name.split(' ')[0]}</span>
                      <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
