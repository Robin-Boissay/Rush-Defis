import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Camera, Check, Copy, Crown, FileSpreadsheet, Flame, Timer, Trophy, Zap } from 'lucide-react';
import type { SessionBundle } from '../types';
import {
  computeHourlyActivity,
  computeSessionBadges,
  computeStandings,
  getChallengePooledValue,
  getCompletionRatio,
  getEffectiveChallengeTarget,
  getUserContributionForChallenge,
} from '../lib/stats';
import { formatChallengeValue, formatHumanDuration } from '../lib/format';
import {
  buildCsvFilename,
  buildSessionLogsCsv,
  buildSessionTextRecap,
} from '../lib/recapExport';
import { Avatar } from './Avatar';
import { ShareCardButton } from './ShareCardButton';

const BADGE_ICONS = {
  crown: Crown,
  flame: Flame,
  timer: Timer,
  camera: Camera,
  zap: Zap,
  trophy: Trophy,
};

interface SessionRecapChartsProps {
  bundle: SessionBundle;
}

export function SessionRecapCharts({ bundle }: SessionRecapChartsProps) {
  const [copiedRecap, setCopiedRecap] = useState(false);
  const hourly = computeHourlyActivity(bundle);
  const badges = computeSessionBadges(bundle);
  const standings = computeStandings(bundle);

  const handleCopyTextRecap = async () => {
    try {
      const text = buildSessionTextRecap(bundle);
      await navigator.clipboard.writeText(text);
      setCopiedRecap(true);
      setTimeout(() => setCopiedRecap(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleExportCsv = () => {
    const csv = buildSessionLogsCsv(bundle);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildCsvFilename(bundle.session.title);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Carte bilan partageable (PNG) + Exports Texte & CSV */}
      <section className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-zinc-900/80 to-indigo-500/10 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-zinc-100">
              Carte bilan &amp; exports
            </h3>
            <p className="text-xs text-zinc-400">
              Exporte le récapitulatif en image PNG, en texte prêt pour WhatsApp/Discord ou en fichier CSV.
            </p>
          </div>
          <ShareCardButton bundle={bundle} />
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-3">
          <button
            type="button"
            onClick={() => void handleCopyTextRecap()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/90 bg-zinc-950/80 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors cursor-pointer"
          >
            {copiedRecap ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-emerald-400" />
            )}
            {copiedRecap ? 'Bilan copié !' : 'Copier bilan texte (Discord / WhatsApp)'}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/90 bg-zinc-950/80 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-indigo-500/40 hover:text-indigo-300 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-indigo-400" />
            Exporter journal (.csv)
          </button>
        </div>
      </section>

      {/* Trophées / Badges de la session */}
      {badges.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Trophées & Performances marquantes
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {badges.map((badge) => {
              const Icon = BADGE_ICONS[badge.icon];
              return (
                <div
                  key={badge.id}
                  className="flex items-center gap-3.5 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-300/90">
                      {badge.title}
                    </p>
                    <p className="truncate font-display text-base font-bold text-zinc-100">
                      {badge.userName}
                    </p>
                    <p className="text-xs text-zinc-400">
                      <span className="font-mono-num font-semibold text-emerald-400">
                        {badge.metricLabel}
                      </span>{' '}
                      · {badge.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Graphique Activité Heure par Heure */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-zinc-100">
              Rythme heure par heure
            </h3>
            <p className="text-xs text-zinc-400">
              Répétitions et actions enregistrées sur la durée de la session
            </p>
          </div>
          <span className="text-xs font-mono-num text-emerald-400">
            {bundle.logs.filter((l) => !l.deleted_at).length} entrées totales
          </span>
        </div>

        <div className="mt-4 h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
              <XAxis dataKey="hourLabel" stroke="#71717a" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#71717a" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#18181b',
                  borderColor: '#27272a',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#f4f4f5',
                }}
              />
              <Bar dataKey="reps" name="Répétitions" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="actions" name="Actions validées" fill="#6366f1" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Tableau détaillé par participant */}
      <section className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-zinc-100">
          Détail par participant
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="pb-2.5 pr-4 font-semibold">Joueur</th>
                <th className="pb-2.5 px-3 font-semibold text-right">Points</th>
                <th className="pb-2.5 px-3 font-semibold text-right">Perso</th>
                <th className="pb-2.5 px-3 font-semibold text-right">Répétitions</th>
                <th className="pb-2.5 pl-3 font-semibold text-right">Chrono</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {standings.participants.map((p, idx) => (
                <tr key={p.userId} className="text-zinc-200">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num text-zinc-500 w-4">#{idx + 1}</span>
                      <Avatar name={p.profile.display_name} src={p.profile.avatar_url} size="xs" />
                      <div>
                        <p className="font-semibold text-zinc-100">{p.profile.display_name}</p>
                        {p.teamName && <p className="text-[10px] text-indigo-300">{p.teamName}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num font-bold text-amber-300">
                    {p.points}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-emerald-400">
                    {p.completionPct}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num">{Math.round(p.repsTotal)}</td>
                  <td className="py-3 pl-3 text-right font-mono-num text-sky-300">
                    {formatHumanDuration(p.timerSecondsTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Matrice complète : Qui a fait combien sur chaque défi */}
        {bundle.challenges.length > 0 && (
          <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Contributions personnelles sur chaque défi
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400">
                    <th className="pb-2 pr-3 font-medium">Défi</th>
                    <th className="pb-2 px-2 font-medium text-right">Total groupe</th>
                    {standings.participants.map((p) => (
                      <th key={p.userId} className="pb-2 px-2 font-medium text-right">
                        {p.profile.display_name.split(' ')[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {bundle.challenges.map((c) => {
                    const groupTotal = getChallengePooledValue(c, bundle.logs);
                    const effectiveTarget = getEffectiveChallengeTarget(
                      c,
                      bundle.session.mode,
                      bundle.participants.length,
                    );
                    const done = getCompletionRatio(groupTotal, effectiveTarget) >= 1;
                    return (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-3 font-medium text-zinc-200">{c.title}</td>
                        <td className="py-2.5 px-2 text-right font-mono-num">
                          <span className={done ? 'text-emerald-400 font-bold' : 'text-zinc-300'}>
                            {formatChallengeValue(c.type, groupTotal, '')}
                            {c.type !== 'boolean' && (
                              <span className="text-zinc-500 font-normal">
                                /{formatChallengeValue(c.type, effectiveTarget, '')}
                              </span>
                            )}
                          </span>
                        </td>
                        {standings.participants.map((p) => {
                          const val = getUserContributionForChallenge(c, bundle.logs, p.userId);
                          const hitBase = val >= c.target_value;
                          return (
                            <td key={p.userId} className="py-2.5 px-2 text-right font-mono-num">
                              <span
                                className={
                                  hitBase
                                    ? 'text-emerald-400 font-bold'
                                    : val > 0
                                      ? 'text-zinc-200'
                                      : 'text-zinc-600'
                                }
                              >
                                {formatChallengeValue(c.type, val, '')}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
