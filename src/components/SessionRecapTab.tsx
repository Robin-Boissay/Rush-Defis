import { Suspense, lazy, type RefObject } from 'react';
import { CheckCircle2, Swords, Timer, Trophy, Users } from 'lucide-react';
import type { SessionBundle } from '../types';
import {
  computeCoopContributionShares,
  formatRaceDelta,
  formatRaceTime,
  isTimeRaceSession,
  type ParticipantStanding,
  type TeamStanding,
} from '../lib/stats';
import { Avatar } from './Avatar';

const SessionRecapCharts = lazy(() =>
  import('./SessionRecapCharts').then((m) => ({
    default: m.SessionRecapCharts,
  })),
);

const COOP_BAR_COLORS = ['bg-sage', 'bg-steel', 'bg-copper', 'bg-ink-secondary'] as const;

export interface SessionRecapStandingsSummary {
  participants: ParticipantStanding[];
  teams: TeamStanding[];
  overallCompletionPct: number;
  completedChallengesCount: number;
  totalChallengeInstances: number;
}

export interface SessionRecapTabProps {
  bundle: SessionBundle;
  standings: SessionRecapStandingsSummary;
  sectionRef?: RefObject<HTMLDivElement | null>;
}

export function SessionRecapTab({ bundle, standings, sectionRef }: SessionRecapTabProps) {
  const { session } = bundle;
  const isCoop = session.mode === 'coop';
  const isTeams = session.mode === 'competitive_teams';
  const isTimeRace = isTimeRaceSession(session);
  const activeLogsCount = bundle.logs.filter((l) => !l.deleted_at).length;

  const coopShares = isCoop ? computeCoopContributionShares(standings.participants) : null;
  const coopRows = isCoop
    ? [...standings.participants]
        .map((p) => {
          const entry = coopShares?.get(p.userId);
          return {
            participant: p,
            sharePct: entry?.sharePct ?? 0,
            volumeLabel: entry?.volumeLabel ?? 'Aucune action',
          };
        })
        .sort(
          (a, b) =>
            b.sharePct - a.sharePct || b.participant.actionsCount - a.participant.actionsCount,
        )
    : [];

  const hasCoopActivity = coopRows.some((r) => r.sharePct > 0);
  const topTeam = standings.teams[0];
  const topParticipant = standings.participants[0];
  const leaderFinishSec =
    isTimeRace && typeof topParticipant?.finishElapsedSeconds === 'number'
      ? topParticipant.finishElapsedSeconds
      : null;

  const modeLabel = isCoop
    ? 'Coopératif'
    : isTeams
      ? 'Équipes'
      : isTimeRace
        ? 'Solo · Au chrono'
        : 'Compétitif Solo';

  return (
    <div ref={sectionRef} className="scroll-mt-20 space-y-6">
      {/* Synthèse rapide du bilan (rendu immédiat sans attendre le chunk graphique) */}
      <section className="rounded-xl border border-hairline bg-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-copper">
              {isCoop ? (
                <Users className="h-3 w-3 shrink-0" />
              ) : isTeams ? (
                <Swords className="h-3 w-3 shrink-0" />
              ) : isTimeRace ? (
                <Timer className="h-3 w-3 shrink-0" />
              ) : (
                <Trophy className="h-3 w-3 shrink-0" />
              )}
              Bilan · {modeLabel}
            </span>
            <h2 className="mt-0.5 truncate font-display text-base sm:text-lg font-bold text-ink">
              Synthèse de la session
            </h2>
          </div>

          <div className="text-right shrink-0">
            <p className="font-mono-num text-xl sm:text-2xl font-bold text-sage leading-none">
              {standings.overallCompletionPct}%
            </p>
            <p className="mt-0.5 font-mono-num text-[10px] uppercase tracking-[0.08em] text-ink-muted">
              Complété
            </p>
          </div>
        </div>

        {/* Indicateurs clés */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-hairline bg-canvas/60 px-3 py-2.5">
            <p className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-ink-muted">
              Défis validés
            </p>
            <p className="mt-1 inline-flex items-center gap-1 font-mono-num text-sm sm:text-base font-bold text-ink">
              <CheckCircle2 className="h-3.5 w-3.5 text-sage shrink-0" />
              <span>
                {standings.completedChallengesCount}/{standings.totalChallengeInstances}
              </span>
            </p>
          </div>

          <div className="rounded-lg border border-hairline bg-canvas/60 px-3 py-2.5">
            <p className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-ink-muted">
              Entrées
            </p>
            <p className="mt-1 font-mono-num text-sm sm:text-base font-bold text-ink">
              {activeLogsCount}
            </p>
          </div>

          {isCoop ? (
            <div className="rounded-lg border border-hairline bg-canvas/60 px-3 py-2.5">
              <p className="font-mono-num text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                Équipe
              </p>
              <p className="mt-1 font-mono-num text-sm sm:text-base font-bold text-ink">
                {standings.participants.length}{' '}
                <span className="text-[11px] font-normal text-ink-secondary">
                  joueur{standings.participants.length > 1 ? 's' : ''}
                </span>
              </p>
            </div>
          ) : isTeams && topTeam ? (
            <div className="rounded-lg border border-hairline bg-canvas/60 px-3 py-2.5 min-w-0">
              <p className="truncate font-mono-num text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                #1 {topTeam.teamName}
              </p>
              <p className="mt-1 font-mono-num text-sm sm:text-base font-bold text-copper">
                {topTeam.points} pts
              </p>
            </div>
          ) : isTimeRace ? (
            <div className="rounded-lg border border-hairline bg-canvas/60 px-3 py-2.5 min-w-0">
              <p className="truncate font-mono-num text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                {topParticipant
                  ? `#1 ${topParticipant.profile.display_name.split(' ')[0]}`
                  : 'Chrono #1'}
              </p>
              <p className="mt-1 font-mono-num text-sm sm:text-base font-bold text-sage">
                {leaderFinishSec !== null
                  ? formatRaceTime(leaderFinishSec)
                  : topParticipant
                    ? `${topParticipant.completionPct}%`
                    : '—'}
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-hairline bg-canvas/60 px-3 py-2.5 min-w-0">
              <p className="truncate font-mono-num text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                {topParticipant
                  ? `#1 ${topParticipant.profile.display_name.split(' ')[0]}`
                  : 'Score #1'}
              </p>
              <p className="mt-1 font-mono-num text-sm sm:text-base font-bold text-copper">
                {topParticipant ? `${topParticipant.points} pts` : '0 pts'}
              </p>
            </div>
          )}
        </div>

        {/* Mode Coopératif : répartition % & volume réel (aucun point arbitraire) */}
        {isCoop && coopRows.length > 0 && (
          <div className="space-y-3 border-t border-hairline pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Répartition de l’effort d’équipe
              </p>
              {!hasCoopActivity && (
                <span className="text-[11px] text-ink-muted">Aucune contribution enregistrée</span>
              )}
            </div>

            {hasCoopActivity && (
              <div
                aria-hidden="true"
                className="flex h-2 w-full overflow-hidden rounded-full bg-surface-elevated"
              >
                {coopRows
                  .filter((r) => r.sharePct > 0)
                  .map((row, idx) => (
                    <div
                      key={row.participant.userId}
                      className={`${COOP_BAR_COLORS[idx % COOP_BAR_COLORS.length]} transition-all duration-500`}
                      style={{ width: `${row.sharePct}%` }}
                    />
                  ))}
              </div>
            )}

            <div className="space-y-2">
              {coopRows.map((row, idx) => (
                <div
                  key={row.participant.userId}
                  className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-canvas/40 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        row.sharePct > 0
                          ? COOP_BAR_COLORS[idx % COOP_BAR_COLORS.length]
                          : 'bg-hairline-strong'
                      }`}
                    />
                    <Avatar
                      name={row.participant.profile.display_name}
                      src={row.participant.profile.avatar_url}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink">
                        {row.participant.profile.display_name}
                      </p>
                      <p className="truncate font-mono-num text-[11px] text-ink-secondary">
                        {row.volumeLabel}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="font-mono-num text-sm font-bold text-sage">{row.sharePct}%</p>
                    <p className="font-mono-num text-[10px] text-ink-muted">de l’effort</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Modes compétitifs : synthèse points équipes ou solo */}
        {!isCoop && isTeams && standings.teams.length > 0 && (
          <div className="space-y-2 border-t border-hairline pt-3.5">
            <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Classement des équipes
            </p>
            <div className="space-y-1.5">
              {standings.teams.map((team, idx) => (
                <div
                  key={team.teamName}
                  className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-canvas/40 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`font-mono-num text-xs font-bold ${
                        idx === 0 ? 'text-copper' : 'text-ink-muted'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="truncate text-xs font-semibold text-ink">{team.teamName}</span>
                    <span className="font-mono-num text-[11px] text-sage shrink-0">
                      {team.completionPct}%
                    </span>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-copper shrink-0">
                    {team.points} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {!isCoop && !isTeams && standings.participants.length > 0 && (
          <div className="space-y-2 border-t border-hairline pt-3.5">
            <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {isTimeRace ? 'Classement au chrono' : 'Classement général'}
            </p>
            <div className="space-y-1.5">
              {standings.participants.slice(0, 5).map((p, idx) => {
                const finishSec =
                  isTimeRace && typeof p.finishElapsedSeconds === 'number'
                    ? p.finishElapsedSeconds
                    : null;
                const deltaSec =
                  finishSec !== null && leaderFinishSec !== null
                    ? finishSec - leaderFinishSec
                    : null;
                return (
                  <div
                    key={p.userId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-canvas/40 px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`font-mono-num text-xs font-bold w-5 ${
                          idx === 0 ? 'text-copper' : 'text-ink-muted'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <Avatar name={p.profile.display_name} src={p.profile.avatar_url} size="xs" />
                      <span className="truncate text-xs font-semibold text-ink">
                        {p.profile.display_name}
                      </span>
                    </div>
                    {isTimeRace ? (
                      <div className="flex items-center gap-2 shrink-0 font-mono-num text-xs">
                        {finishSec !== null ? (
                          <>
                            {idx > 0 && deltaSec !== null && (
                              <span className="text-[11px] text-ink-muted">
                                {formatRaceDelta(deltaSec)}
                              </span>
                            )}
                            <span className="font-bold text-sage">
                              {formatRaceTime(finishSec)}
                            </span>
                          </>
                        ) : (
                          <span className="text-ink-secondary">{p.completionPct}%</span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5 shrink-0 font-mono-num text-xs">
                        <span className="text-sage">{p.completionPct}%</span>
                        <span className="font-bold text-copper">{p.points} pts</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Graphiques détaillés, badges et carte partageable (lazy-loadé pour isoler recharts) */}
      <Suspense
        fallback={
          <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-xs text-ink-secondary">
            Chargement des graphiques du bilan…
          </div>
        }
      >
        <SessionRecapCharts bundle={bundle} />
      </Suspense>
    </div>
  );
}
