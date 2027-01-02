import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  ChevronRight,
  Clock,
  Crown,
  Dumbbell,
  Flame,
  Medal,
  RefreshCw,
  Trophy,
  UserPlus,
  Zap,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import { getLeaguePeriodLabel, sortLeagueMembers } from '../lib/leagues';
import type { LeagueMemberRow, LeagueMetric, LeaguePeriod } from '../types';
import { Avatar } from './Avatar';

interface FriendsLeagueSectionProps {
  userId: string;
  acceptedFriendsCount: number;
  onGoToFriends?: () => void;
}

const PERIOD_OPTIONS: readonly { key: LeaguePeriod; label: string }[] = [
  { key: 'month', label: 'Ce mois-ci' },
  { key: 'all_time', label: 'Tout temps' },
] as const;

const METRIC_OPTIONS: readonly {
  key: LeagueMetric;
  label: string;
  shortLabel: string;
  icon: typeof Clock;
}[] = [
  { key: 'hours', label: 'Heures', shortLabel: 'Heures de rush', icon: Clock },
  { key: 'reps', label: 'Répétitions', shortLabel: 'Répétitions', icon: Flame },
  { key: 'sessions', label: 'Sessions', shortLabel: 'Sessions jouées', icon: Trophy },
  { key: 'streak', label: 'Séries', shortLabel: 'Semaines actives', icon: Zap },
] as const;

function formatHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h`;
}

function formatPrimaryMetric(row: LeagueMemberRow, metric: LeagueMetric): string {
  switch (metric) {
    case 'hours':
      return formatHours(row.totalHoursPlayed);
    case 'reps':
      return `${row.totalReps.toLocaleString('fr-FR')} reps`;
    case 'sessions':
      return `${row.totalSessions} session${row.totalSessions > 1 ? 's' : ''}`;
    case 'streak':
      return `${row.activeWeekStreak} sem.`;
  }
}

function formatCompactPrimaryValue(row: LeagueMemberRow, metric: LeagueMetric): string {
  switch (metric) {
    case 'hours':
      return formatHours(row.totalHoursPlayed);
    case 'reps':
      return row.totalReps.toLocaleString('fr-FR');
    case 'sessions':
      return String(row.totalSessions);
    case 'streak':
      return `${row.activeWeekStreak} sem.`;
  }
}

function formatPrimaryUnitCaption(row: LeagueMemberRow, metric: LeagueMetric): string {
  switch (metric) {
    case 'hours':
      return 'de rush';
    case 'reps':
      return 'répétitions';
    case 'sessions':
      return row.totalSessions > 1 ? 'sessions' : 'session';
    case 'streak':
      return row.activeWeekStreak > 1 ? 'semaines de suite' : 'semaine active';
  }
}

function getRankColorClass(rank: number): string {
  if (rank === 1) return 'text-copper';
  if (rank === 2) return 'text-steel';
  if (rank === 3) return 'text-sage';
  return 'text-ink-muted';
}

function getPodiumCardStyle(rank: number, isSelf: boolean): string {
  if (rank === 1) {
    return 'border-copper/55 bg-surface shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-copper)_18%,transparent)]';
  }
  if (rank === 2) {
    return 'border-steel/40 bg-surface';
  }
  if (rank === 3) {
    return 'border-sage/35 bg-surface';
  }
  return isSelf ? 'border-copper/40 bg-surface' : 'border-hairline bg-surface';
}

export function FriendsLeagueSection({
  userId,
  acceptedFriendsCount,
  onGoToFriends,
}: FriendsLeagueSectionProps) {
  const [period, setPeriod] = useState<LeaguePeriod>('month');
  const [metric, setMetric] = useState<LeagueMetric>('hours');

  const leagueQuery = useQuery({
    queryKey: ['friendsLeague', userId, period] as const,
    queryFn: () => dataService.getFriendsLeague(userId, period),
    enabled: Boolean(userId),
  });

  const sortedMembers = useMemo(() => {
    const members = leagueQuery.data?.members ?? [];
    return sortLeagueMembers(members, metric);
  }, [leagueQuery.data?.members, metric]);

  const periodLabel = leagueQuery.data?.periodLabel ?? getLeaguePeriodLabel(period);
  const activeMetricMeta = METRIC_OPTIONS.find((m) => m.key === metric) ?? METRIC_OPTIONS[0];
  const podiumMembers = sortedMembers.slice(0, 3);
  const hasAnyPeriodActivity = sortedMembers.some(
    (m) => m.totalSessions > 0 || m.totalHoursPlayed > 0 || m.totalReps > 0 || m.activeWeekStreak > 0,
  );
  const selfRankIndex = sortedMembers.findIndex((m) => m.isSelf);

  return (
    <div className="space-y-5">
      {/* En-tête de saison + filtres période / métrique */}
      <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-copper">
                <Calendar className="h-3.5 w-3.5" />
                SAISON · {periodLabel}
              </span>
              {!leagueQuery.isLoading && sortedMembers.length > 0 && (
                <span className="font-mono-num text-[11px] text-ink-muted">
                  · {sortedMembers.length} joueur{sortedMembers.length > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-secondary">
              Classement amical entre toi et tes amis acceptés — seules les statistiques agrégées sont partagées.
            </p>
          </div>

          {/* Sélecteur de période */}
          <div
            role="group"
            aria-label="Période du classement"
            className="inline-flex self-start rounded-lg border border-hairline bg-canvas p-1 shrink-0"
          >
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPeriod(opt.key)}
                  className={`rounded-md px-3 py-1.5 font-display text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-ink text-canvas'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sélecteur de métrique */}
        <div
          role="group"
          aria-label="Critère de classement"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {METRIC_OPTIONS.map(({ key, label, icon: Icon }) => {
            const active = metric === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setMetric(key)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 font-display text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'border-copper/55 bg-copper-soft text-copper'
                    : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* États de chargement / erreur */}
      {leagueQuery.isLoading ? (
        <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-sm text-ink-muted">
          Calcul du classement de la ligue...
        </div>
      ) : leagueQuery.isError ? (
        <div className="rounded-xl border border-coral/40 bg-coral-soft/50 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-ink">
            Impossible de charger le classement de la ligue pour le moment.
          </p>
          <button
            type="button"
            onClick={() => void leagueQuery.refetch()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3.5 py-2 font-display text-xs font-bold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Réessayer
          </button>
        </div>
      ) : (
        <>
          {/* Bannière incitative si aucun ami accepté */}
          {acceptedFriendsCount === 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-dashed border-hairline-strong bg-surface/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <p className="font-display text-sm font-bold text-ink">
                  Tu es encore seul dans ta ligue
                </p>
                <p className="text-xs text-ink-secondary">
                  Ajoute tes amis pour comparer vos heures de rush, répétitions et séries hebdomadaires.
                </p>
              </div>
              {onGoToFriends && (
                <button
                  type="button"
                  onClick={onGoToFriends}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-ink px-3.5 py-2 font-display text-xs font-bold text-canvas transition-colors hover:opacity-90 shrink-0 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Ajouter des amis
                </button>
              )}
            </div>
          )}

          {/* Note douce si aucune activité sur le mois en cours */}
          {period === 'month' && !hasAnyPeriodActivity && sortedMembers.length > 0 && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-hairline bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-secondary">
                Aucune session enregistrée en <strong className="text-ink">{periodLabel}</strong> pour l’instant.
              </p>
              <button
                type="button"
                onClick={() => setPeriod('all_time')}
                className="inline-flex self-start items-center gap-1.5 rounded-lg border border-hairline-strong bg-canvas px-3 py-1.5 font-display text-xs font-bold text-ink transition-colors hover:bg-surface-elevated cursor-pointer"
              >
                Voir le classement Tout temps
              </button>
            </div>
          )}

          {/* Podium Top 3 */}
          {podiumMembers.length > 0 && (
            <section className="space-y-2.5" aria-label="Podium Top 3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Podium · {activeMetricMeta.shortLabel}
                </h2>
                {selfRankIndex >= 0 && (
                  <span className="font-mono-num text-[11px] text-ink-secondary">
                    Ta position :{' '}
                    <strong className="text-copper">
                      #{selfRankIndex + 1}/{sortedMembers.length}
                    </strong>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {podiumMembers.map((row, idx) => {
                  const rank = idx + 1;
                  const rankColor = getRankColorClass(rank);
                  return (
                    <Link
                      key={row.profile.id}
                      to={`/friends/${encodeURIComponent(row.profile.id)}`}
                      className={`group flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors hover:bg-surface-elevated ${getPodiumCardStyle(
                        rank,
                        row.isSelf,
                      )}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            name={row.profile.display_name}
                            src={row.profile.avatar_url}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-display text-sm font-bold text-ink">
                                {row.profile.display_name}
                              </p>
                              {row.isSelf && (
                                <span className="rounded-full border border-copper/45 bg-copper-soft px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase tracking-wider text-copper shrink-0">
                                  Toi
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-ink-muted">
                              {row.topExerciseLabel ? `Top : ${row.topExerciseLabel}` : 'Prêt pour le rush'}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 font-mono-num text-sm font-extrabold shrink-0 ${rankColor}`}
                        >
                          {rank === 1 ? (
                            <Crown className="h-4 w-4 text-copper" />
                          ) : (
                            <Medal className="h-3.5 w-3.5" />
                          )}
                          #{rank}
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-2 border-t border-hairline/70 pt-3">
                        <div>
                          <p className="font-mono-num text-xl font-extrabold leading-none text-ink">
                            {formatCompactPrimaryValue(row, metric)}
                          </p>
                          <p className="mt-1 text-[11px] text-ink-muted">
                            {formatPrimaryUnitCaption(row, metric)}
                          </p>
                        </div>

                        <div className="text-right font-mono-num text-[11px] text-ink-secondary">
                          <p>
                            {row.totalSessions} sess. · {formatHours(row.totalHoursPlayed)}
                          </p>
                          {row.mvpWinsCount > 0 && (
                            <p className="text-copper font-semibold">
                              {row.mvpWinsCount} MVP
                            </p>
                          )}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Classement complet */}
          {sortedMembers.length > 0 && (
            <section className="space-y-2.5" aria-label="Classement complet de la ligue">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Classement complet ({sortedMembers.length})
                </h2>
                <span className="font-mono-num text-[11px] text-ink-muted">
                  Tri : {activeMetricMeta.label}
                </span>
              </div>

              <div className="divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-surface">
                {sortedMembers.map((row, idx) => {
                  const rank = idx + 1;
                  return (
                    <Link
                      key={row.profile.id}
                      to={`/friends/${encodeURIComponent(row.profile.id)}`}
                      className={`group flex items-center justify-between gap-3 px-3.5 py-3.5 sm:px-4 transition-colors hover:bg-surface-elevated ${
                        row.isSelf ? 'bg-copper-soft/30' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`w-7 shrink-0 text-center font-mono-num text-sm font-extrabold ${getRankColorClass(
                            rank,
                          )}`}
                        >
                          #{rank}
                        </span>

                        <Avatar
                          name={row.profile.display_name}
                          src={row.profile.avatar_url}
                          size="sm"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-display text-sm font-bold text-ink">
                              {row.profile.display_name}
                            </span>
                            {row.isSelf && (
                              <span className="rounded-full border border-copper/45 bg-copper-soft px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase tracking-wider text-copper shrink-0">
                                Toi
                              </span>
                            )}
                            {row.mvpWinsCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded-full border border-copper/30 bg-canvas px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-copper shrink-0">
                                <Crown className="h-2.5 w-2.5" />
                                {row.mvpWinsCount} MVP
                              </span>
                            )}
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-ink-muted">
                            {row.topExerciseLabel && (
                              <span className="inline-flex items-center gap-1 text-ink-secondary">
                                <Dumbbell className="h-3 w-3 text-sage shrink-0" />
                                {row.topExerciseLabel}
                              </span>
                            )}
                            <span className="font-mono-num">
                              {row.totalSessions} sess. · {formatHours(row.totalHoursPlayed)} ·{' '}
                              {row.totalReps.toLocaleString('fr-FR')} reps
                            </span>
                            {row.activeWeekStreak > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-mono-num text-steel">
                                <Zap className="h-3 w-3 shrink-0" />
                                {row.activeWeekStreak} sem.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-sm font-extrabold text-ink">
                          {formatPrimaryMetric(row, metric)}
                        </span>
                        <ChevronRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
