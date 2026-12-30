import { useEffect, useState } from 'react';
import {
  Clock,
  Crown,
  Play,
  Shuffle,
  Swords,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Friendship, Session, SessionMode, SessionParticipant } from '../types';
import { dataService } from '../services/dataService';
import { formatClock } from '../lib/format';
import { Avatar } from './Avatar';
import { ConfirmModal } from './ConfirmModal';

interface SessionLobbyProps {
  session: Session;
  participants: SessionParticipant[];
  challengesCount: number;
  currentUserId: string;
  isHost: boolean;
  onRefresh: () => Promise<void>;
  onStartSession: () => Promise<void>;
  onNotify: (message: string) => void;
}

const DEFAULT_TEAMS = ['Équipe A', 'Équipe B', 'Équipe C'];

export function SessionLobby({
  session,
  participants,
  challengesCount,
  currentUserId,
  isHost,
  onRefresh,
  onStartSession,
  onNotify,
}: SessionLobbyProps) {
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [customTeamInput, setCustomTeamInput] = useState('');
  const [extraTeams, setExtraTeams] = useState<string[]>([]);
  const [participantToRemove, setParticipantToRemove] = useState<SessionParticipant | null>(null);

  useEffect(() => {
    if (!isHost) return;
    let active = true;
    dataService
      .listFriendships(currentUserId)
      .then((list) => {
        if (active) setFriends(list.filter((f) => f.status === 'accepted'));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUserId, isHost]);

  const participantUserIds = new Set(participants.map((p) => p.user_id));
  const invitableFriends = friends.filter(
    (f) => f.friend && !participantUserIds.has(f.friend.id),
  );

  const availableTeams = Array.from(
    new Set([
      ...DEFAULT_TEAMS,
      ...extraTeams,
      ...participants.map((p) => p.team_name).filter((t): t is string => Boolean(t)),
    ]),
  );

  const handleModeChange = async (nextMode: SessionMode) => {
    if (!isHost || nextMode === session.mode) return;
    setBusyId('mode');
    try {
      await dataService.updateSessionMode(session.id, nextMode);
      await onRefresh();
      onNotify(
        nextMode === 'coop'
          ? 'Mode passé en Coopératif.'
          : nextMode === 'competitive_teams'
            ? 'Mode passé en Compétitif Équipes.'
            : 'Mode passé en Compétitif Solo.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleTeamChange = async (participant: SessionParticipant, teamName: string) => {
    setBusyId(participant.id);
    try {
      await dataService.updateParticipantTeam(participant.id, teamName);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleAutoBalance = async () => {
    if (!isHost || participants.length < 2) return;
    setBusyId('balance');
    try {
      const teamPool = availableTeams.slice(0, Math.min(2, availableTeams.length));
      const shuffled = [...participants].sort(() => Math.random() - 0.5);
      await Promise.all(
        shuffled.map((p, idx) =>
          dataService.updateParticipantTeam(p.id, teamPool[idx % teamPool.length]),
        ),
      );
      await onRefresh();
      onNotify('Équipes réparties équitablement !');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddFriend = async (friendId: string, friendName: string) => {
    setBusyId(friendId);
    try {
      const nextTeam =
        session.mode === 'competitive_teams'
          ? participants.length % 2 === 0
            ? availableTeams[0]
            : availableTeams[1] || availableTeams[0]
          : null;
      await dataService.addParticipantToSession(session.id, friendId, nextTeam);
      await onRefresh();
      onNotify(`${friendName} a rejoint la salle d’attente !`);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveParticipant = (participant: SessionParticipant) => {
    if (participant.role === 'host') return;
    setParticipantToRemove(participant);
  };

  const handleConfirmRemoveParticipant = async () => {
    if (!participantToRemove) return;
    const target = participantToRemove;
    const name = target.profile?.display_name || 'ce participant';
    setBusyId(target.id);
    try {
      await dataService.removeParticipantFromSession(target.id);
      await onRefresh();
      onNotify(`${name} a été retiré de la session.`);
      setParticipantToRemove(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleAddCustomTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customTeamInput.trim();
    if (!clean) return;
    if (!availableTeams.includes(clean)) {
      setExtraTeams((prev) => [...prev, clean]);
    }
    setCustomTeamInput('');
  };

  return (
    <section className="rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-indigo-950/35 via-zinc-900/90 to-zinc-950 p-5 space-y-5">
      {/* Unified Waiting Hero Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-pulse" />
              Salle d’attente
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950/80 px-2.5 py-0.5 font-mono-num text-xs text-zinc-300">
              <Clock className="h-3 w-3 text-emerald-400" />
              {formatClock(session.duration_seconds)}
            </span>
            {!isHost && (
              <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800/80 px-2.5 py-0.5 text-xs text-zinc-300">
                {session.mode === 'coop' ? (
                  <Users className="h-3 w-3" />
                ) : (
                  <Swords className="h-3 w-3" />
                )}
                {session.mode === 'coop'
                  ? 'Coopératif'
                  : session.mode === 'competitive_teams'
                    ? 'Compétitif Équipes'
                    : 'Compétitif Solo'}
              </span>
            )}
          </div>

          <h1 className="font-display text-2xl font-bold text-zinc-100 leading-tight">
            {session.title}
          </h1>
          {session.description && <p className="text-xs text-zinc-400">{session.description}</p>}
          <p className="text-xs text-zinc-400">
            {participants.length} participant{participants.length > 1 ? 's' : ''} prêt
            {participants.length > 1 ? 's' : ''} · {challengesCount} défi
            {challengesCount > 1 ? 's' : ''} configuré{challengesCount > 1 ? 's' : ''}
          </p>
        </div>

        <div className="shrink-0">
          {isHost ? (
            <button
              type="button"
              onClick={() => void onStartSession()}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/15 hover:bg-emerald-400 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Lancer la session
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3.5 py-2.5 text-xs text-zinc-400">
              En attente du lancement par l’hôte…
            </span>
          )}
        </div>
      </div>

      {/* Lobby Configuration */}
      <div className="space-y-4 border-t border-zinc-800/80 pt-4">
        {/* Mode switch for host */}
        {isHost && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Mode de jeu
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'coop', label: 'Coopératif', icon: Users },
                  { value: 'competitive_solo', label: 'Solo', icon: Swords },
                  { value: 'competitive_teams', label: 'Équipes', icon: Swords },
                ] as const
              ).map(({ value, label, icon: Icon }) => {
                const active = session.mode === value;
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={busyId === 'mode'}
                    onClick={() => void handleModeChange(value)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Participants & Teams */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {session.mode === 'competitive_teams'
                ? 'Participants & équipes'
                : 'Participants'}
            </p>
            {isHost && session.mode === 'competitive_teams' && participants.length >= 2 && (
              <button
                type="button"
                disabled={busyId === 'balance'}
                onClick={() => void handleAutoBalance()}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/20 cursor-pointer"
              >
                <Shuffle className="h-3 w-3" />
                Répartir au hasard
              </button>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {participants.map((p) => {
              const name = p.profile?.display_name || 'Participant';
              const canEditTeam =
                session.mode === 'competitive_teams' && (isHost || p.user_id === currentUserId);
              const canRemove = isHost && p.role !== 'host';

              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={name} src={p.profile?.avatar_url} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-zinc-100">{name}</span>
                        {p.role === 'host' && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            <Crown className="h-2.5 w-2.5" /> Hôte
                          </span>
                        )}
                      </div>
                      {p.team_name && !canEditTeam && (
                        <p className="text-[11px] text-indigo-300">{p.team_name}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canEditTeam && (
                      <select
                        aria-label={`Équipe de ${name}`}
                        value={p.team_name || availableTeams[0]}
                        disabled={busyId === p.id}
                        onChange={(e) => void handleTeamChange(p, e.target.value)}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                      >
                        {availableTeams.map((team) => (
                          <option key={team} value={team}>
                            {team}
                          </option>
                        ))}
                      </select>
                    )}
                    {canRemove && (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={() => void handleRemoveParticipant(p)}
                        title={`Retirer ${name}`}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Custom team name creation in team mode */}
          {isHost && session.mode === 'competitive_teams' && (
            <form onSubmit={handleAddCustomTeam} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={customTeamInput}
                onChange={(e) => setCustomTeamInput(e.target.value)}
                placeholder="Ajouter un nom d’équipe (ex : Team Alpha)..."
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!customTeamInput.trim()}
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                Créer équipe
              </button>
            </form>
          )}
        </div>
        {/* Quick-add friends not yet in session */}
        {isHost && invitableFriends.length > 0 && (
          <div className="space-y-2 border-t border-zinc-800/80 pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Ajouter un ami directement
            </p>
            <div className="flex flex-wrap gap-2">
              {invitableFriends.map((f) => {
                const friend = f.friend!;
                return (
                  <button
                    key={friend.id}
                    type="button"
                    disabled={busyId === friend.id}
                    onClick={() => void handleAddFriend(friend.id, friend.display_name)}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
                  >
                    <Avatar name={friend.display_name} src={friend.avatar_url} size="sm" />
                    <span>{friend.display_name}</span>
                    <UserPlus className="h-3.5 w-3.5 text-emerald-400" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(participantToRemove)}
        title="Retirer ce participant ?"
        description={`Retirer ${participantToRemove?.profile?.display_name || 'ce participant'} de la salle d’attente ?`}
        confirmLabel="Retirer"
        variant="danger"
        loading={Boolean(participantToRemove && busyId === participantToRemove.id)}
        onCancel={() => {
          if (!busyId) setParticipantToRemove(null);
        }}
        onConfirm={handleConfirmRemoveParticipant}
      />
    </section>
  );
}
