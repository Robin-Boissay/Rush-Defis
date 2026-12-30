import { useState } from 'react';
import { Camera, Filter, MessageSquare, SmilePlus, Undo2, X } from 'lucide-react';
import type {
  Challenge,
  ProgressLog,
  ProgressLogReaction,
  ReactionEmoji,
  SessionParticipant,
} from '../types';
import {
  filterActivityLogs,
  REACTION_EMOJIS,
  summarizeLogReactions,
  type ActivityFeedFilters,
} from '../lib/reactions';
import { getParticipantName } from '../lib/stats';
import { formatChallengeValue, formatRelativeTime } from '../lib/format';
import { Avatar } from './Avatar';

interface ActivityFeedTabProps {
  logs: ProgressLog[];
  reactions: ProgressLogReaction[];
  challenges: Challenge[];
  participants: SessionParticipant[];
  currentUserId: string;
  isHost: boolean;
  canLogProgress: boolean;
  onUndo: (log: ProgressLog) => Promise<void>;
  onToggleReaction: (logId: string, emoji: ReactionEmoji) => Promise<void>;
  onOpenPhoto: (log: ProgressLog) => void;
}

export function ActivityFeedTab({
  logs,
  reactions,
  challenges,
  participants,
  currentUserId,
  isHost,
  canLogProgress,
  onUndo,
  onToggleReaction,
  onOpenPhoto,
}: ActivityFeedTabProps) {
  const [filters, setFilters] = useState<ActivityFeedFilters>({
    userId: 'all',
    challengeId: 'all',
    photosOnly: false,
    notesOnly: false,
  });
  const [pickerLogId, setPickerLogId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const challengeMap = new Map(challenges.map((c) => [c.id, c]));
  const filteredLogs = filterActivityLogs(logs, filters);
  const hasFilters =
    filters.userId !== 'all' ||
    filters.challengeId !== 'all' ||
    filters.photosOnly ||
    filters.notesOnly;

  const handleReact = async (logId: string, emoji: ReactionEmoji) => {
    const key = `${logId}-${emoji}`;
    if (busyKey === key) return;
    setBusyKey(key);
    setPickerLogId(null);
    try {
      await onToggleReaction(logId, emoji);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Barre de filtres du Fil Live */}
      {logs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-800/80 bg-zinc-900/55 p-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400">
            <Filter className="h-3.5 w-3.5" />
            Filtrer :
          </span>

          <select
            aria-label="Filtrer par joueur"
            value={filters.userId}
            onChange={(e) => setFilters((prev) => ({ ...prev, userId: e.target.value }))}
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/50 focus:outline-none"
          >
            <option value="all">Tous les joueurs</option>
            {participants.map((p) => (
              <option key={p.user_id} value={p.user_id}>
                {p.user_id === currentUserId
                  ? `${p.profile?.display_name || 'Toi'} (Toi)`
                  : p.profile?.display_name || 'Joueur'}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrer par défi"
            value={filters.challengeId}
            onChange={(e) => setFilters((prev) => ({ ...prev, challengeId: e.target.value }))}
            className="max-w-[190px] truncate rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-emerald-500/50 focus:outline-none"
          >
            <option value="all">Tous les défis</option>
            {challenges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-pressed={filters.photosOnly}
            onClick={() => setFilters((prev) => ({ ...prev, photosOnly: !prev.photosOnly }))}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              filters.photosOnly
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-300'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Camera className="h-3 w-3" />
            Photos
          </button>

          <button
            type="button"
            aria-pressed={filters.notesOnly}
            onClick={() => setFilters((prev) => ({ ...prev, notesOnly: !prev.notesOnly }))}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              filters.notesOnly
                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <MessageSquare className="h-3 w-3" />
            Avec note
          </button>

          {hasFilters && (
            <button
              type="button"
              onClick={() =>
                setFilters({ userId: 'all', challengeId: 'all', photosOnly: false, notesOnly: false })
              }
              className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer"
            >
              <X className="h-3 w-3" />
              Effacer
            </button>
          )}

          <span className="ml-auto font-mono-num text-[11px] text-zinc-500">
            {filteredLogs.length}/{logs.length}
          </span>
        </div>
      )}

      {/* Liste des entrées */}
      {logs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
          Aucune activité enregistrée pour le moment. Coche un défi pour lancer la machine !
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center space-y-2">
          <p className="text-sm text-zinc-300">Aucune entrée ne correspond à ces filtres.</p>
          <button
            type="button"
            onClick={() =>
              setFilters({ userId: 'all', challengeId: 'all', photosOnly: false, notesOnly: false })
            }
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            Tout afficher
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredLogs.map((log) => {
            const ch = challengeMap.get(log.challenge_id);
            const player = participants.find((p) => p.user_id === log.user_id)?.profile;
            const playerName = getParticipantName(participants, log.user_id);
            const canUndo = canLogProgress && (log.user_id === currentUserId || isHost);
            const reactionSummary = summarizeLogReactions(
              log.id,
              reactions,
              currentUserId,
              participants,
            );
            const pickerOpen = pickerLogId === log.id;

            return (
              <div
                key={log.id}
                className="rounded-xl border border-zinc-800/80 bg-zinc-900/55 px-4 py-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={playerName} src={player?.avatar_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm text-zinc-200">
                        <strong className="font-semibold text-zinc-100">{playerName}</strong>{' '}
                        {ch?.type === 'boolean' ? (
                          <span className="text-emerald-400">a validé {ch.title}</span>
                        ) : ch?.type === 'photo_periodic' ? (
                          <span className="text-amber-300">
                            a posté la photo H{log.slot_index || '?'}
                          </span>
                        ) : (
                          <>
                            <span className="font-mono-num font-bold text-emerald-400">
                              +
                              {formatChallengeValue(
                                ch?.type || 'counter',
                                log.delta_value,
                                ch?.unit || '',
                              )}
                            </span>{' '}
                            <span className="text-zinc-400">sur {ch?.title}</span>
                          </>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span>{formatRelativeTime(log.created_at)}</span>
                        {log.note && (
                          <>
                            <span>•</span>
                            <span className="text-zinc-300">« {log.note} »</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {log.photo_url && (
                      <button
                        type="button"
                        onClick={() => onOpenPhoto(log)}
                        className="h-10 w-10 overflow-hidden rounded-lg border border-zinc-700 cursor-pointer"
                      >
                        <img
                          src={log.photo_url}
                          alt="Miniature"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}
                    {canUndo && (
                      <button
                        type="button"
                        onClick={() => void onUndo(log)}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
                        title="Annuler cette entrée"
                        aria-label="Annuler cette entrée"
                      >
                        <Undo2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Barre de réactions / encouragements */}
                <div className="flex flex-wrap items-center gap-1.5 pl-11">
                  {reactionSummary.map((item) => (
                    <button
                      key={item.emoji}
                      type="button"
                      disabled={busyKey === `${log.id}-${item.emoji}`}
                      onClick={() => void handleReact(log.id, item.emoji)}
                      title={item.authorNames.join(', ')}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors cursor-pointer ${
                        item.reactedByMe
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                          : 'border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <span>{item.emoji}</span>
                      <span className="font-mono-num text-[11px] font-semibold">{item.count}</span>
                    </button>
                  ))}

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setPickerLogId(pickerOpen ? null : log.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-zinc-800/90 bg-zinc-950/60 px-2 py-0.5 text-[11px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 cursor-pointer"
                      title="Réagir"
                      aria-label="Ajouter une réaction"
                    >
                      <SmilePlus className="h-3.5 w-3.5" />
                      {reactionSummary.length === 0 && <span>Réagir</span>}
                    </button>

                    {pickerOpen && (
                      <div className="absolute left-0 bottom-full mb-1.5 z-20 flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 p-1 shadow-xl">
                        {REACTION_EMOJIS.map(({ emoji, label }) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleReact(log.id, emoji)}
                            title={label}
                            className="rounded-lg px-2 py-1 text-base hover:bg-zinc-800 active:scale-95 transition-transform cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
