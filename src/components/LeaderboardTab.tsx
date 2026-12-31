import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ChevronRight, Crown, Flame, Swords, Timer, UserPlus } from 'lucide-react';
import type { Session } from '../types';
import type { ParticipantStanding, TeamStanding } from '../lib/stats';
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

  const topPoints = Math.max(1, participants[0]?.points ?? 0);
  const totalGroupPoints = participants.reduce((acc, p) => acc + Math.max(0, p.points), 0);
  const hasScorers = participants.length >= 2 && (participants[0]?.points ?? 0) > 0;
  const podiumOrder =
    participants.length >= 3
      ? [
          { standing: participants[1], rank: 2 },
          { standing: participants[0], rank: 1 },
          { standing: participants[2], rank: 3 },
        ]
      : participants.length === 2
        ? [
            { standing: participants[0], rank: 1 },
            { standing: participants[1], rank: 2 },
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
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-300">
                    <Swords className="h-3.5 w-3.5" />
                    {teams[0].teamName} ({teams[0].points} pts)
                  </span>
                  <span className="font-mono-num text-[11px] text-amber-300 font-semibold">
                    {lead === 0 ? 'Égalité parfaite !' : `+${lead} pts`}
                  </span>
                  <span className="font-bold text-indigo-300">
                    {teams[1].teamName} ({teams[1].points} pts)
                  </span>
                </div>
                <div className="flex h-3 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="bg-emerald-500 transition-all duration-500"
                    style={{ width: `${Math.max(5, Math.min(95, share0))}%` }}
                  />
                  <div className="bg-indigo-500 flex-1 transition-all duration-500" />
                </div>
              </div>
            );
          })()}

          <div className="grid gap-3 sm:grid-cols-2">
            {teams.map((team, idx) => (
              <div
                key={team.teamName}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  idx === 0
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-zinc-800 bg-zinc-900/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-num text-lg font-bold text-amber-300">
                      #{idx + 1}
                    </span>
                    <h3 className="truncate font-display text-lg font-bold text-zinc-100">
                      {team.teamName}
                    </h3>
                  </div>
                  <span className="font-mono-num text-xl font-bold text-emerald-400 shrink-0">
                    {team.points} pts
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${idx === 0 ? 'bg-amber-400' : 'bg-indigo-400'}`}
                    style={{ width: `${team.completionPct}%` }}
                  />
                </div>
                <p className="text-xs text-zinc-400">
                  {team.completionPct}% complété ·{' '}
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
            return (
              <div
                key={standing.userId}
                className={`relative flex flex-col items-center rounded-2xl border p-3.5 text-center ${
                  isFirst
                    ? 'border-amber-400/50 bg-gradient-to-b from-amber-500/15 to-zinc-900/80 pb-5 pt-5'
                    : isSecond
                      ? 'border-zinc-700 bg-zinc-900/70'
                      : 'border-amber-900/50 bg-zinc-900/60'
                }`}
              >
                {isFirst && (
                  <Crown className="mb-1.5 h-5 w-5 text-amber-400" />
                )}
                <Avatar
                  name={standing.profile.display_name}
                  src={standing.profile.avatar_url}
                  size={isFirst ? 'md' : 'sm'}
                  className={isFirst ? 'ring-2 ring-amber-400/70' : ''}
                />
                <span
                  className={`mt-2 rounded-full px-2 py-0.5 font-mono-num text-[10px] font-bold ${
                    isFirst
                      ? 'bg-amber-400 text-zinc-950'
                      : isSecond
                        ? 'bg-zinc-300 text-zinc-950'
                        : 'bg-amber-700/70 text-amber-100'
                  }`}
                >
                  #{rank}
                </span>
                <p className="mt-1.5 w-full truncate text-xs sm:text-sm font-bold text-zinc-100">
                  {standing.profile.display_name.split(' ')[0]}
                </p>
                <p className="font-mono-num text-sm sm:text-base font-bold text-emerald-400">
                  {standing.points} pts
                </p>
                <p className="font-mono-num text-[10px] text-zinc-500">
                  {standing.completionPct}% perso
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Liste détaillée de tous les participants */}
      <div className="space-y-2.5">
        {participants.map((p, idx) => {
          const isMe = p.userId === currentUserId;
          const canViewProfile = isMe || acceptedFriendIds.has(p.userId);
          const canAddFriend =
            !isMe && !addedFriendIds.has(p.userId) && !knownFriendIds.has(p.userId);
          const barWidthPct =
            p.points > 0 ? Math.max(6, Math.round((p.points / topPoints) * 100)) : 0;
          const sharePct =
            totalGroupPoints > 0 ? Math.round((p.points / totalGroupPoints) * 100) : 0;

          const identityContent = (
            <>
              <Avatar name={p.profile.display_name} src={p.profile.avatar_url} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p
                    className={`truncate font-semibold text-zinc-100 ${
                      canViewProfile ? 'group-hover:text-emerald-300 transition-colors' : ''
                    }`}
                  >
                    {p.profile.display_name}
                  </p>
                  {isMe && (
                    <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Toi
                    </span>
                  )}
                  {p.teamName && (
                    <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-300">
                      {p.teamName}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400">
                  {p.completedIndividual}/{p.totalIndividual} défis perso · {p.actionsCount}{' '}
                  action{p.actionsCount > 1 ? 's' : ''}
                  {session.mode === 'coop' && sharePct > 0 ? ` · ${sharePct}% des pts` : ''}
                </p>
              </div>
            </>
          );

          return (
            <div
              key={p.userId}
              className={`rounded-2xl border p-4 space-y-3 ${
                isMe
                  ? 'border-emerald-500/40 bg-emerald-950/15'
                  : 'border-zinc-800/90 bg-zinc-900/65'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className={`font-mono-num text-base font-bold w-6 text-center shrink-0 ${
                      idx === 0
                        ? 'text-amber-400'
                        : idx === 1
                          ? 'text-zinc-300'
                          : idx === 2
                            ? 'text-amber-600'
                            : 'text-zinc-500'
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
                      className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-emerald-500/40 hover:text-emerald-300 transition-colors"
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
                      className="rounded-lg border border-zinc-800 p-2 text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-400 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <div className="text-right">
                    <p className="font-mono-num text-base font-bold text-emerald-400">
                      {session.mode === 'coop' ? `${p.completionPct}%` : `${p.points} pts`}
                    </p>
                    <p className="font-mono-num text-[11px] text-zinc-500">
                      {session.mode === 'coop' ? `${p.points} pts` : `${p.completionPct}% perso`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Barre comparative + métriques détaillées */}
              <div className="space-y-2 pl-9">
                <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      idx === 0 ? 'bg-amber-400' : isMe ? 'bg-emerald-400' : 'bg-indigo-400'
                    }`}
                    style={{ width: `${barWidthPct}%` }}
                  />
                </div>

                {(p.repsTotal > 0 || p.timerSecondsTotal > 0 || p.photosCount > 0) && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                    {p.repsTotal > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-zinc-950/80 border border-zinc-800 px-2 py-0.5 font-mono-num">
                        <Flame className="h-3 w-3 text-emerald-400" />
                        {Math.round(p.repsTotal)} reps
                      </span>
                    )}
                    {p.timerSecondsTotal > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-zinc-950/80 border border-zinc-800 px-2 py-0.5 font-mono-num">
                        <Timer className="h-3 w-3 text-sky-400" />
                        {formatHumanDuration(p.timerSecondsTotal)}
                      </span>
                    )}
                    {p.photosCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-zinc-950/80 border border-zinc-800 px-2 py-0.5 font-mono-num">
                        <Camera className="h-3 w-3 text-amber-300" />
                        {p.photosCount} photo{p.photosCount > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
