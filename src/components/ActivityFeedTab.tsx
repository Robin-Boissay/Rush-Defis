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
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline bg-surface p-3">
          <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            <Filter className="h-3.5 w-3.5" />
            Filtrer :
          </span>

          <select
            aria-label="Filtrer par joueur"
            value={filters.userId}
            onChange={(e) => setFilters((prev) => ({ ...prev, userId: e.target.value }))}
            className="max-w-full min-w-0 rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-ink/45 focus:outline-none"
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
            className="min-w-0 max-w-full sm:max-w-48 truncate rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-ink/45 focus:outline-none"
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
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              filters.photosOnly
                ? 'border-copper/45 bg-copper-soft text-copper'
                : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
            }`}
          >
            <Camera className="h-3 w-3" />
            Photos
          </button>

          <button
            type="button"
            aria-pressed={filters.notesOnly}
            onClick={() => setFilters((prev) => ({ ...prev, notesOnly: !prev.notesOnly }))}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              filters.notesOnly
                ? 'border-sage/35 bg-sage-soft text-sage'
                : 'border-hairline bg-canvas text-ink-secondary hover:text-ink'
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
              className="inline-flex items-center gap-1 rounded-md border border-hairline-strong bg-surface-elevated px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <X className="h-3 w-3" />
              Effacer
            </button>
          )}

          <span className="ml-auto font-mono-num text-[11px] text-ink-muted">
            {filteredLogs.length}/{logs.length}
          </span>
        </div>
      )}

      {/* Liste des entrées */}
      {logs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/60 p-8 text-center text-sm text-ink-secondary">
          Aucune activité enregistrée pour le moment. Coche un défi pour lancer la machine !
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-hairline-strong bg-surface/60 p-8 text-center space-y-2.5">
          <p className="text-sm text-ink-secondary">Aucune entrée ne correspond à ces filtres.</p>
          <button
            type="button"
            onClick={() =>
              setFilters({ userId: 'all', challengeId: 'all', photosOnly: false, notesOnly: false })
            }
            className="rounded-lg border border-hairline-strong bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-elevated transition-colors cursor-pointer"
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
                className="rounded-xl border border-hairline bg-surface px-4 py-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={playerName} src={player?.avatar_url} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm text-ink-secondary">
                        <strong className="font-semibold text-ink">{playerName}</strong>{' '}
                        {ch?.type === 'boolean' ? (
                          <span className="text-sage">a validé {ch.title}</span>
                        ) : ch?.type === 'photo_periodic' ? (
                          <span className="text-copper">
                            a posté la photo H{log.slot_index || '?'}
                          </span>
                        ) : (
                          <>
                            <span className="font-mono-num font-bold text-sage">
                              +
                              {formatChallengeValue(
                                ch?.type || 'counter',
                                log.delta_value,
                                ch?.unit || '',
                              )}
                            </span>{' '}
                            <span className="text-ink-secondary">sur {ch?.title}</span>
                          </>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                        <span>{formatRelativeTime(log.created_at)}</span>
                        {log.note && (
                          <>
                            <span>•</span>
                            <span className="text-ink-secondary">« {log.note} »</span>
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
                        className="h-10 w-10 overflow-hidden rounded-lg border border-hairline-strong cursor-pointer"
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
                        className="rounded-lg p-1.5 text-ink-muted hover:bg-coral-soft hover:text-coral transition-colors cursor-pointer"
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
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition-colors cursor-pointer ${
                        item.reactedByMe
                          ? 'border-sage/35 bg-sage-soft text-sage'
                          : 'border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:text-ink'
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
                      className="inline-flex items-center gap-1 rounded-md border border-hairline bg-canvas px-2 py-0.5 text-[11px] text-ink-muted hover:border-hairline-strong hover:text-ink transition-colors cursor-pointer"
                      title="Réagir"
                      aria-label="Ajouter une réaction"
                    >
                      <SmilePlus className="h-3.5 w-3.5" />
                      {reactionSummary.length === 0 && <span>Réagir</span>}
                    </button>

                    {pickerOpen && (
                      <div className="absolute left-0 bottom-full mb-1.5 z-20 flex items-center gap-1 rounded-xl border border-hairline-strong bg-surface-elevated p-1 shadow-2xl">
                        {REACTION_EMOJIS.map(({ emoji, label }) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void handleReact(log.id, emoji)}
                            title={label}
                            className="rounded-lg px-2 py-1 text-base hover:bg-surface-hover active:scale-95 transition-transform cursor-pointer"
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
