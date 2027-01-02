import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ChevronRight,
  Crown,
  Flame,
  Swords,
  Timer,
  UserPlus,
} from 'lucide-react';
import type { Session } from '../types';
import {
  computeCoopContributionShares,
  formatRaceDelta,
  formatRaceTime,
  isTimeRaceSession,
  type ParticipantStanding,
  type TeamStanding,
} from '../lib/stats';
import { formatHumanDuration } from '../lib/format';
import { dataService } from '../services/dataService';
import { Avatar } from './Avatar';

interface LeaderboardTabProps {
  session: Session;
  participants: ParticipantStanding[];
  teams: TeamStanding[];
  currentUserId: string;
  addedFriendIds: Set<string>;
  onAddFriend: (targetUserId: string) => Promise<void>;
}

export function LeaderboardTab({
  session,
  participants,
  teams,
  currentUserId,
  addedFriendIds,
  onAddFriend,
}: LeaderboardTabProps) {
  const [knownFriendIds, setKnownFriendIds] = useState<Set<string>>(new Set());
  const [acceptedFriendIds, setAcceptedFriendIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    dataService
      .listFriendships(currentUserId)
      .then((list) => {
        if (!active) return;
        const known = new Set<string>();
        const accepted = new Set<string>();
        for (const f of list) {
          const otherId = f.requester_id === currentUserId ? f.addressee_id : f.requester_id;
          known.add(otherId);
          if (f.status === 'accepted') {
            accepted.add(otherId);
          }
        }
        setKnownFriendIds(known);
        setAcceptedFriendIds(accepted);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUserId]);

  const isCoop = session.mode === 'coop';
  const isTimeRace = isTimeRaceSession(session);
  const isCompleted = session.status === 'completed';
  const coopShares = isCoop ? computeCoopContributionShares(participants) : null;
  const orderedParticipants = isCoop
    ? [...participants].sort(
        (a, b) =>
          (coopShares?.get(b.userId)?.sharePct ?? 0) - (coopShares?.get(a.userId)?.sharePct ?? 0),
      )
    : participants;

  const leaderFinishSeconds =
    isTimeRace && typeof orderedParticipants[0]?.finishElapsedSeconds === 'number'
      ? orderedParticipants[0].finishElapsedSeconds
      : null;
  const finishersCount = isTimeRace
    ? orderedParticipants.filter((p) => typeof p.finishElapsedSeconds === 'number').length
    : 0;
  const hasRaceGroups =
    isTimeRace && finishersCount > 0 && finishersCount < orderedParticipants.length;

  const topPoints = Math.max(1, orderedParticipants[0]?.points ?? 0);
  const topCoopSharePct = isCoop
    ? Math.max(0, ...orderedParticipants.map((p) => coopShares?.get(p.userId)?.sharePct ?? 0))
    : 0;
  const hasScorers =
    orderedParticipants.length >= 2 &&
    (isCoop
      ? topCoopSharePct > 0
      : isTimeRace
        ? orderedParticipants.some(
            (p) => typeof p.finishElapsedSeconds === 'number' || p.completionPct > 0,
          )
        : (orderedParticipants[0]?.points ?? 0) > 0);
  const podiumOrder =
    orderedParticipants.length >= 3
      ? [
          { standing: orderedParticipants[1], rank: 2 },
          { standing: orderedParticipants[0], rank: 1 },
          { standing: orderedParticipants[2], rank: 3 },
        ]
      : orderedParticipants.length === 2
        ? [
            { standing: orderedParticipants[0], rank: 1 },
            { standing: orderedParticipants[1], rank: 2 },
          ]
        : [];

  return (
    <div className="space-y-5">
      {/* Duel & Classement Équipes si mode competitive_teams */}
      {session.mode === 'competitive_teams' && teams.length > 0 && (
        <div className="space-y-3">
          {teams.length === 2 && (teams[0].points > 0 || teams[1].points > 0) && (() => {
            const totalTeamPts = Math.max(1, teams[0].points + teams[1].points);
            const share0 = Math.round((teams[0].points / totalTeamPts) * 100);
            const lead = teams[0].points - teams[1].points;
            return (
              <div className="rounded-xl border border-hairline bg-surface p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-sage">
                    <Swords className="h-3.5 w-3.5" />
                    {teams[0].teamName} ({teams[0].points} pts)
                  </span>
                  <span className="font-mono-num text-[11px] text-copper font-semibold">
                    {lead === 0 ? 'Égalité parfaite !' : `+${lead} pts`}
                  </span>
                  <span className="font-bold text-steel">
                    {teams[1].teamName} ({teams[1].points} pts)
                  </span>
                </div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-elevated">
                  <div
                    className="bg-sage transition-all duration-500"
                    style={{ width: `${Math.max(5, Math.min(95, share0))}%` }}
                  />
                  <div className="bg-steel flex-1 transition-all duration-500" />
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {teams.map((team, idx) => (
              <div
                key={team.teamName}
                className={`rounded-xl border p-4 space-y-2.5 ${
                  idx === 0
                    ? 'border-copper/45 bg-surface'
                    : 'border-hairline bg-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-mono-num text-lg font-bold ${
                        idx === 0 ? 'text-copper' : 'text-ink-secondary'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <h3 className="truncate font-display text-lg font-bold text-ink">
                      {team.teamName}
                    </h3>
                  </div>
                  <span className="font-mono-num text-xl font-bold text-sage shrink-0">
                    {team.points} pts
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                  <div
                    className={`h-full rounded-full ${idx === 0 ? 'bg-copper' : 'bg-steel'}`}
                    style={{ width: `${team.completionPct}%` }}
                  />
                </div>
                <p className="text-xs text-ink-secondary">
                  <span className="font-mono-num">{team.completionPct}%</span> complété ·{' '}
                  {team.members.map((m) => m.profile.display_name).join(', ')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Podium visuel Top 3 */}
      {hasScorers && podiumOrder.length >= 2 && (
        <div
          className={`grid gap-3 items-end ${
            podiumOrder.length === 3 ? 'grid-cols-3' : 'grid-cols-2 max-w-md mx-auto'
          }`}
        >
          {podiumOrder.map(({ standing, rank }) => {
            const isFirst = rank === 1;
            const isSecond = rank === 2;
            const coopEntry = coopShares?.get(standing.userId);
            const finishSec =
              typeof standing.finishElapsedSeconds === 'number'
                ? standing.finishElapsedSeconds
                : null;
            const deltaSec =
              finishSec !== null && leaderFinishSeconds !== null
                ? finishSec - leaderFinishSeconds
                : null;
            return (
              <div
                key={standing.userId}
                className={`relative flex flex-col items-center rounded-xl border p-3.5 text-center ${
                  isFirst
                    ? 'border-copper/45 bg-surface pb-5 pt-5'
                    : isSecond
                      ? 'border-hairline-strong bg-surface'
                      : 'border-hairline bg-surface'
                }`}
              >
                {isFirst && <Crown className="mb-1.5 h-5 w-5 text-copper" />}
                <Avatar
                  name={standing.profile.display_name}
                  src={standing.profile.avatar_url}
                  size={isFirst ? 'md' : 'sm'}
                  className={isFirst ? 'ring-2 ring-copper/60' : ''}
                />
                <span
                  className={`mt-2 rounded-md px-2 py-0.5 font-mono-num text-[10px] font-bold ${
                    isFirst
                      ? 'bg-copper text-canvas'
                      : isSecond
                        ? 'bg-ink text-canvas'
                        : 'border border-hairline-strong bg-surface-elevated text-ink-secondary'
                  }`}
                >
                  #{rank}
                </span>
                <p className="mt-1.5 w-full truncate font-display text-xs sm:text-sm font-bold text-ink">
                  {standing.profile.display_name.split(' ')[0]}
                </p>
                {isCoop ? (
                  <>
                    <p className="font-mono-num text-sm sm:text-base font-bold text-sage">
                      {coopEntry?.sharePct ?? 0}%
                    </p>
                    <p className="text-[10px] text-ink-muted">contrib. équipe</p>
                    {coopEntry && (
                      <p className="mt-0.5 w-full truncate font-mono-num text-[10px] text-ink-secondary">
                        {coopEntry.volumeLabel}
                      </p>
                    )}
                  </>
                ) : isTimeRace ? (
                  finishSec !== null ? (
                    <>
                      <p className="font-mono-num text-sm sm:text-base font-bold text-sage">
                        {formatRaceTime(finishSec)}
                      </p>
                      <p className="font-mono-num text-[10px] text-ink-muted">
                        {isFirst ? 'Leader' : deltaSec !== null ? formatRaceDelta(deltaSec) : 'Arrivé'}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-mono-num text-sm sm:text-base font-bold text-ink">
                        {standing.completionPct}%
                      </p>
                      <p className="text-[10px] text-ink-muted">
                        {isCompleted ? 'Non terminé' : 'En course'}
                      </p>
                    </>
                  )
                ) : (
                  <>
                    <p className="font-mono-num text-sm sm:text-base font-bold text-sage">
                      {standing.points} pts
                    </p>
                    <p className="font-mono-num text-[10px] text-ink-muted">
                      {standing.completionPct}% perso
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Liste détaillée de tous les participants */}
      <div className="space-y-2.5">
        {orderedParticipants.map((p, idx) => {
          const isMe = p.userId === currentUserId;
          const canViewProfile = isMe || acceptedFriendIds.has(p.userId);
          const canAddFriend =
            !isMe && !addedFriendIds.has(p.userId) && !knownFriendIds.has(p.userId);
          const coopEntry = coopShares?.get(p.userId);
          const sharePct = coopEntry?.sharePct ?? 0;
          const finishSec =
            isTimeRace && typeof p.finishElapsedSeconds === 'number'
              ? p.finishElapsedSeconds
              : null;
          const deltaSec =
            finishSec !== null && leaderFinishSeconds !== null
              ? finishSec - leaderFinishSeconds
              : null;
          const showFinishersHeader = hasRaceGroups && idx === 0;
          const showRunnersHeader = hasRaceGroups && idx === finishersCount;

          const barWidthPct = isCoop
            ? sharePct > 0 && topCoopSharePct > 0
              ? Math.max(6, Math.round((sharePct / topCoopSharePct) * 100))
              : 0
            : isTimeRace
              ? finishSec !== null
                ? 100
                : Math.max(p.completionPct > 0 ? 6 : 0, p.completionPct)
              : p.points > 0
                ? Math.max(6, Math.round((p.points / topPoints) * 100))
                : 0;

          const identityContent = (
            <>
              <Avatar name={p.profile.display_name} src={p.profile.avatar_url} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p
                    className={`truncate font-semibold text-ink ${
                      canViewProfile ? 'group-hover:text-sage transition-colors' : ''
                    }`}
                  >
                    {p.profile.display_name}
                  </p>
                  {isMe && (
                    <span className="rounded-md border border-sage/35 bg-sage-soft px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-sage">
                      Toi
                    </span>
                  )}
                  {isTimeRace && finishSec !== null && (
                    <span className="inline-flex items-center gap-0.5 rounded-md border border-sage/35 bg-sage-soft px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-sage">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      Arrivé
                    </span>
                  )}
                  {p.teamName && (
                    <span className="rounded-md border border-steel/35 bg-steel-soft px-1.5 py-0.5 text-[10px] font-medium text-steel">
                      {p.teamName}
                    </span>
                  )}
                </div>
                {isCoop ? (
                  <p className="text-xs text-ink-secondary">
                    <span className="font-mono-num">
                      {coopEntry?.volumeLabel ?? 'Aucune action'}
                    </span>
                    {sharePct > 0 ? ` · ${sharePct}% de l'effort` : ''}
                  </p>
                ) : (
                  <p className="text-xs text-ink-secondary">
                    <span className="font-mono-num">
                      {p.completedIndividual}/{p.totalIndividual}
                    </span>{' '}
                    défi{p.totalIndividual > 1 ? 's' : ''} ·{' '}
                    <span className="font-mono-num">{p.actionsCount}</span> action
                    {p.actionsCount > 1 ? 's' : ''}
                  </p>
                )}
              </div>
            </>
          );

          return (
            <div key={p.userId} className="space-y-2">
              {showFinishersHeader && (
                <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-sage">
                  Arrivés ({finishersCount})
                </p>
              )}
              {showRunnersHeader && (
                <p className="pt-1 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  {isCompleted ? 'Non terminés' : 'En cours'} (
                  {orderedParticipants.length - finishersCount})
                </p>
              )}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  isMe ? 'border-sage/35 bg-sage-soft/40' : 'border-hairline bg-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`font-mono-num text-base font-bold w-6 text-center shrink-0 ${
                        idx === 0
                          ? 'text-copper'
                          : idx === 1
                            ? 'text-ink'
                            : idx === 2
                              ? 'text-ink-secondary'
                              : 'text-ink-muted'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    {canViewProfile ? (
                      <Link
                        to={`/friends/${encodeURIComponent(p.userId)}`}
                        className="group flex items-center gap-3 min-w-0 flex-1"
                        title={`Voir le profil de ${p.profile.display_name}`}
                      >
                        {identityContent}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {identityContent}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {canViewProfile && !isMe && (
                      <Link
                        to={`/friends/${encodeURIComponent(p.userId)}`}
                        title={`Voir le profil de ${p.profile.display_name}`}
                        aria-label={`Voir le profil de ${p.profile.display_name}`}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-hairline bg-canvas px-2 py-1 text-[11px] font-medium text-ink-secondary hover:border-hairline-strong hover:text-ink transition-colors"
                      >
                        <span className="hidden sm:inline">Profil</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                    {canAddFriend && (
                      <button
                        type="button"
                        onClick={() => void onAddFriend(p.userId)}
                        title="Ajouter en ami"
                        aria-label={`Ajouter ${p.profile.display_name} en ami`}
                        className="rounded-lg border border-hairline bg-canvas p-2 text-ink-secondary hover:border-sage/35 hover:text-sage transition-colors cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <div className="text-right">
                      {isCoop ? (
                        <>
                          <p className="font-mono-num text-base font-bold text-sage">{sharePct}%</p>
                          <p className="font-mono-num text-[11px] text-ink-muted">contrib. équipe</p>
                        </>
                      ) : isTimeRace ? (
                        finishSec !== null ? (
                          <>
                            <p className="font-mono-num text-base font-bold text-sage">
                              {formatRaceTime(finishSec)}
                            </p>
                            <p className="font-mono-num text-[11px] text-ink-muted">
                              {idx === 0
                                ? 'Meilleur chrono'
                                : deltaSec !== null
                                  ? formatRaceDelta(deltaSec)
                                  : 'Arrivé'}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-mono-num text-base font-bold text-ink">
                              {p.completionPct}%
                            </p>
                            <p className="font-mono-num text-[11px] text-ink-muted">
                              {isCompleted ? 'Non terminé' : 'En course'}
                            </p>
                          </>
                        )
                      ) : (
                        <>
                          <p className="font-mono-num text-base font-bold text-sage">
                            {p.points} pts
                          </p>
                          <p className="font-mono-num text-[11px] text-ink-muted">
                            {p.completionPct}% perso
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Barre comparative + métriques détaillées */}
                <div className="space-y-2 pl-9">
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-elevated">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        idx === 0 ? 'bg-copper' : isMe || finishSec !== null ? 'bg-sage' : 'bg-steel'
                      }`}
                      style={{ width: `${barWidthPct}%` }}
                    />
                  </div>

                  {(p.repsTotal > 0 || p.timerSecondsTotal > 0 || p.photosCount > 0) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                      {p.repsTotal > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-surface-elevated px-2 py-0.5 font-mono-num">
                          <Flame className="h-3 w-3 text-sage" />
                          {Math.round(p.repsTotal)} reps
                        </span>
                      )}
                      {p.timerSecondsTotal > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-surface-elevated px-2 py-0.5 font-mono-num">
                          <Timer className="h-3 w-3 text-steel" />
                          {formatHumanDuration(p.timerSecondsTotal)}
                        </span>
                      )}
                      {p.photosCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-surface-elevated px-2 py-0.5 font-mono-num">
                          <Camera className="h-3 w-3 text-copper" />
                          {p.photosCount} photo{p.photosCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
