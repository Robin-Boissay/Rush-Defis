// Conservé en commentaire pour une éventuelle réactivation des exports texte/CSV :
// import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Camera,
  // Check,
  // Copy,
  Crown,
  // FileSpreadsheet,
  Flame,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import type { SessionBundle } from '../types';
import {
  computeCoopContributionShares,
  computeHourlyActivity,
  computeSessionBadges,
  computeStandings,
  getChallengePooledValue,
  getCompletionRatio,
  getEffectiveChallengeTarget,
  getUserContributionForChallenge,
} from '../lib/stats';
import { formatChallengeValue, formatHumanDuration } from '../lib/format';
// Conservé en commentaire pour une éventuelle réactivation des exports texte/CSV :
// import {
//   buildCsvFilename,
//   buildSessionLogsCsv,
//   buildSessionTextRecap,
// } from '../lib/recapExport';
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
  // Exports texte & CSV mis en veille (conservés pour réactivation éventuelle)
  // const [copiedRecap, setCopiedRecap] = useState(false);
  const hourly = computeHourlyActivity(bundle);
  const rawBadges = computeSessionBadges(bundle);
  const standings = computeStandings(bundle);
  const isCoop = bundle.session.mode === 'coop';
  const coopShares = isCoop ? computeCoopContributionShares(standings.participants) : null;
  const orderedParticipants = isCoop
    ? [...standings.participants].sort(
        (a, b) =>
          (coopShares?.get(b.userId)?.sharePct ?? 0) - (coopShares?.get(a.userId)?.sharePct ?? 0),
      )
    : standings.participants;
  const badges = isCoop
    ? rawBadges.map((badge) => {
        if (badge.id !== 'mvp') return badge;
        const share = coopShares?.get(badge.userId);
        return {
          ...badge,
          title: 'Moteur du groupe',
          description: "Plus forte contribution à l'effort collectif",
          metricLabel: share
            ? `${share.sharePct}% de l'effort`
            : `${orderedParticipants[0]?.completionPct ?? 0}%`,
        };
      })
    : rawBadges;

  // const handleCopyTextRecap = async () => {
  //   try {
  //     const text = buildSessionTextRecap(bundle);
  //     await navigator.clipboard.writeText(text);
  //     setCopiedRecap(true);
  //     setTimeout(() => setCopiedRecap(false), 2200);
  //   } catch {
  //     // ignore
  //   }
  // };
  //
  // const handleExportCsv = () => {
  //   const csv = buildSessionLogsCsv(bundle);
  //   const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  //   const url = URL.createObjectURL(blob);
  //   const link = document.createElement('a');
  //   link.href = url;
  //   link.download = buildCsvFilename(bundle.session.title);
  //   document.body.appendChild(link);
  //   link.click();
  //   link.remove();
  //   URL.revokeObjectURL(url);
  // };

  return (
    <div className="space-y-6">
      {/* Carte bilan partageable (PNG) */}
      <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-ink">Carte bilan</h3>
          <ShareCardButton bundle={bundle} />
        </div>

        {/* Boutons d'export texte (Discord / WhatsApp) et CSV temporairement désactivés :
        <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-hairline pt-3">
          <button
            type="button"
            onClick={() => void handleCopyTextRecap()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-elevated transition-colors cursor-pointer"
          >
            {copiedRecap ? (
              <Check className="h-3.5 w-3.5 text-sage" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-sage" />
            )}
            {copiedRecap ? 'Bilan copié !' : 'Copier bilan texte (Discord / WhatsApp)'}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-elevated transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-steel" />
            Exporter journal (.csv)
          </button>
        </div>
        */}
      </section>

      {/* Trophées / Badges de la session */}
      {badges.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            Trophées & Performances marquantes
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {badges.map((badge) => {
              const Icon = BADGE_ICONS[badge.icon];
              return (
                <div
                  key={badge.id}
                  className="flex items-center gap-3.5 rounded-xl border border-hairline bg-surface p-4"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-copper-soft border border-copper/35 text-copper">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-copper">
                      {badge.title}
                    </p>
                    <p className="truncate font-display text-base font-bold text-ink">
                      {badge.userName}
                    </p>
                    <p className="text-xs text-ink-secondary">
                      <span className="font-mono-num font-semibold text-sage">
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
      <section className="rounded-xl border border-hairline bg-surface p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-ink">Rythme heure par heure</h3>
            <p className="text-xs text-ink-secondary">
              Répétitions et actions enregistrées sur la durée de la session
            </p>
          </div>
          <span className="text-xs font-mono-num text-sage">
            {bundle.logs.filter((l) => !l.deleted_at).length} entrées totales
          </span>
        </div>

        <div className="mt-4 h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-hairline)" vertical={false} />
              <XAxis
                dataKey="hourLabel"
                stroke="var(--color-ink-muted)"
                fontSize={12}
                tickLine={false}
                axisLine={false}
              />
              <YAxis stroke="var(--color-ink-muted)" fontSize={12} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--color-surface-elevated)',
                  borderColor: 'var(--color-hairline-strong)',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: 'var(--color-ink)',
                }}
              />
              <Bar dataKey="reps" name="Répétitions" fill="var(--color-sage)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="actions" name="Actions validées" fill="var(--color-steel)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Tableau détaillé par participant */}
      <section className="rounded-xl border border-hairline bg-surface p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-ink">Détail par participant</h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline font-mono-num text-[11px] uppercase tracking-[0.08em] text-ink-muted">
                <th className="pb-2.5 pr-4 font-semibold">Joueur</th>
                <th className="pb-2.5 px-3 font-semibold text-right">
                  {isCoop ? 'Contrib.' : 'Points'}
                </th>
                <th className="pb-2.5 px-3 font-semibold text-right">
                  {isCoop ? 'Actions' : 'Perso'}
                </th>
                <th className="pb-2.5 px-3 font-semibold text-right">Répétitions</th>
                <th className="pb-2.5 pl-3 font-semibold text-right">Chrono</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {orderedParticipants.map((p, idx) => {
                const coopEntry = coopShares?.get(p.userId);
                return (
                  <tr key={p.userId} className="text-ink-secondary">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-num text-ink-muted w-4">#{idx + 1}</span>
                        <Avatar name={p.profile.display_name} src={p.profile.avatar_url} size="xs" />
                        <div>
                          <p className="font-semibold text-ink">{p.profile.display_name}</p>
                          {p.teamName && <p className="text-[10px] text-steel">{p.teamName}</p>}
                        </div>
                      </div>
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono-num font-bold ${
                        isCoop ? 'text-sage' : 'text-copper'
                      }`}
                    >
                      {isCoop ? `${coopEntry?.sharePct ?? 0}%` : p.points}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-sage">
                      {isCoop ? p.actionsCount : `${p.completionPct}%`}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-ink">
                      {Math.round(p.repsTotal)}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono-num text-steel">
                      {formatHumanDuration(p.timerSecondsTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Matrice complète : Qui a fait combien sur chaque défi */}
        {bundle.challenges.length > 0 && (
          <div className="pt-3 border-t border-hairline space-y-2.5">
            <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Contributions personnelles sur chaque défi
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-hairline text-ink-muted">
                    <th className="pb-2 pr-3 font-medium">Défi</th>
                    <th className="pb-2 px-2 font-medium text-right">Total groupe</th>
                    {orderedParticipants.map((p) => (
                      <th key={p.userId} className="pb-2 px-2 font-medium text-right">
                        {p.profile.display_name.split(' ')[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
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
                        <td className="py-2.5 pr-3 font-medium text-ink">{c.title}</td>
                        <td className="py-2.5 px-2 text-right font-mono-num">
                          <span className={done ? 'text-sage font-bold' : 'text-ink-secondary'}>
                            {formatChallengeValue(c.type, groupTotal, '')}
                            {c.type !== 'boolean' && (
                              <span className="text-ink-muted font-normal">
                                /{formatChallengeValue(c.type, effectiveTarget, '')}
                              </span>
                            )}
                          </span>
                        </td>
                        {orderedParticipants.map((p) => {
                          const val = getUserContributionForChallenge(c, bundle.logs, p.userId);
                          const hitBase = val >= c.target_value;
                          return (
                            <td key={p.userId} className="py-2.5 px-2 text-right font-mono-num">
                              <span
                                className={
                                  hitBase
                                    ? 'text-sage font-bold'
                                    : val > 0
                                      ? 'text-ink'
                                      : 'text-ink-muted'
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
