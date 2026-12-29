import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Camera, Clock, Flame, Timer, Trophy, Users, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { SessionBundle } from '../types';
import { computeGlobalStats, computeStandings } from '../lib/stats';
import { formatHumanDuration, formatShortDate } from '../lib/format';
import { Avatar } from '../components/Avatar';

export function StatsPage() {
  const { profile } = useAuth();
  const [bundles, setBundles] = useState<SessionBundle[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const list = await dataService.listMySessions(profile.id);
      setBundles(list);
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

  const stats = computeGlobalStats(profile.id, bundles);

  const sessionTimeline = [...bundles]
    .reverse()
    .map((b) => ({
      name: b.session.title.length > 16 ? `${b.session.title.slice(0, 15)}…` : b.session.title,
      completion: computeStandings(b).overallCompletionPct,
      participants: b.participants.length,
    }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-zinc-100">Statistiques & Records</h1>
        <p className="text-sm text-zinc-400">
          Tes cumuls à vie, tes records personnels et tes performances avec chaque ami.
        </p>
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
      <section className="grid gap-3.5 sm:grid-cols-2">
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
      </section>

      {/* Cumuls à vie + Graphique progression sessions */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Totaux par type d'exercice */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5">
          <h2 className="font-display text-base font-bold text-zinc-100">
            Cumuls à vie par exercice
          </h2>
          <p className="text-xs text-zinc-400">Total personnel sur l’ensemble de tes sessions</p>

          {stats.totalsByUnit.length === 0 ? (
            <p className="mt-6 text-center text-xs text-zinc-500">Aucune répétition enregistrée.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {stats.totalsByUnit.slice(0, 7).map((item) => {
                const max = stats.totalsByUnit[0].total || 1;
                const widthPct = Math.max(6, Math.round((item.total / max) * 100));
                return (
                  <div key={item.unit}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="capitalize font-medium text-zinc-200">{item.unit}</span>
                      <span className="font-mono-num font-bold text-emerald-400">
                        {item.total.toLocaleString('fr-FR')}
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
        </section>

        {/* Taux de complétion par session */}
        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5">
          <h2 className="font-display text-base font-bold text-zinc-100">
            Complétion par session (%)
          </h2>
          <p className="text-xs text-zinc-400">Évolution de la réussite du groupe au fil du temps</p>

          {sessionTimeline.length === 0 ? (
            <p className="mt-6 text-center text-xs text-zinc-500">Lance ta première session pour voir ta courbe.</p>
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
              return (
                <div
                  key={fs.friend.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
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
                    <div className="text-right shrink-0">
                      <p className="font-mono-num text-sm font-bold text-emerald-400">
                        {fs.avgCompletionTogether}%
                      </p>
                      <p className="text-[10px] text-zinc-500">réussite duo</p>
                    </div>
                  </div>

                  {/* Face-à-face points */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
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
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
