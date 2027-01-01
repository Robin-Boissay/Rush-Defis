import { Timer } from 'lucide-react';
import { formatMinutesSeconds } from '../lib/format';
import {
  computeLivePresenceStopwatchSeconds,
  sortPresenceMembers,
  type SessionPresenceMember,
} from '../lib/presence';
import { Avatar } from './Avatar';

export interface SessionPresenceBarProps {
  members: ReadonlyArray<SessionPresenceMember>;
  currentUserId?: string | null;
  nowMs: number;
  className?: string;
}

const MAX_VISIBLE_AVATARS = 4;

function getShortMemberLabel(member: SessionPresenceMember, currentUserId?: string | null): string {
  if (currentUserId && member.userId === currentUserId) {
    return 'Toi';
  }
  const cleaned = member.displayName.replace(/\s*\(Toi\)\s*$/i, '').trim();
  const firstWord = cleaned.split(/\s+/)[0];
  return firstWord || member.displayName;
}

export function SessionPresenceBar({
  members,
  currentUserId,
  nowMs,
  className = '',
}: SessionPresenceBarProps) {
  const sortedMembers = sortPresenceMembers(members, currentUserId);
  const activeRunners = sortedMembers.filter((member) => member.activeStopwatch !== null);

  if (sortedMembers.length === 0) {
    return null;
  }

  // Rester invisible si seul l'utilisateur courant est connecté sans chrono actif
  if (
    sortedMembers.length === 1 &&
    Boolean(currentUserId && sortedMembers[0].userId === currentUserId) &&
    activeRunners.length === 0
  ) {
    return null;
  }

  const visibleAvatars = sortedMembers.slice(0, MAX_VISIBLE_AVATARS);
  const extraCount = Math.max(0, sortedMembers.length - MAX_VISIBLE_AVATARS);
  const onlineNames = sortedMembers.map((member) => member.displayName).join(', ');

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Présence en direct : ${sortedMembers.length} ${
        sortedMembers.length > 1 ? 'joueurs en ligne' : 'joueur en ligne'
      }`}
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline bg-surface/90 px-3 py-2 min-w-0 max-w-full overflow-hidden ${className}`}
    >
      {/* Compteur en ligne + mini-avatars empilés */}
      <div className="flex items-center gap-2 min-w-0" title={onlineNames}>
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sage opacity-60 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-sage" />
        </span>

        <div className="flex items-center -space-x-1.5 shrink-0">
          {visibleAvatars.map((member) => (
            <Avatar
              key={member.userId}
              name={member.displayName}
              src={member.avatarUrl}
              size="xs"
              className={`ring-2 ring-surface ${member.activeStopwatch ? 'border-copper/70' : ''}`}
            />
          ))}
          {extraCount > 0 && (
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full border border-hairline-strong bg-surface-elevated font-mono-num text-[10px] font-semibold text-ink-secondary ring-2 ring-surface shrink-0"
              aria-label={`et ${extraCount} autres`}
            >
              +{extraCount}
            </span>
          )}
        </div>

        <span className="font-mono-num text-xs font-semibold text-ink whitespace-nowrap">
          {sortedMembers.length} en ligne
        </span>
      </div>

      {/* Chronos actifs en direct */}
      {activeRunners.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          {activeRunners.map((member) => {
            const stopwatch = member.activeStopwatch;
            if (!stopwatch) return null;
            const liveSeconds = computeLivePresenceStopwatchSeconds(stopwatch, nowMs);
            const shortName = getShortMemberLabel(member, currentUserId);
            return (
              <div
                key={`${member.userId}-${stopwatch.challengeId}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-copper/35 bg-copper-soft px-2 py-1 text-xs min-w-0 max-w-full"
              >
                <Timer className="h-3.5 w-3.5 shrink-0 text-copper" aria-hidden="true" />
                <span className="font-semibold text-ink shrink-0">{shortName}</span>
                <span className="text-copper/60 shrink-0" aria-hidden="true">
                  ·
                </span>
                <span className="truncate text-ink-secondary max-w-[9rem] sm:max-w-[12rem]">
                  {stopwatch.challengeTitle}
                </span>
                <span className="font-mono-num font-semibold text-copper shrink-0">
                  {formatMinutesSeconds(liveSeconds)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
