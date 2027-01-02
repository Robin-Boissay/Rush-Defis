import { Camera, CheckCircle2, Flag, TrendingUp } from 'lucide-react';
import type { Session } from '../types';
import {
  formatRaceTime,
  hasSessionTimeLimit,
  isTimeRaceSession,
  type NextPhotoSlotCountdown,
  type ParticipantStanding,
  type SessionGlobalPace,
} from '../lib/stats';
import { formatHumanDuration } from '../lib/format';

export interface SessionProgressGaugeProps {
  session: Session;
  isCompleted: boolean;
  overallCompletionPct: number;
  completedChallengesCount: number;
  totalChallengeInstances: number;
  timePct: number;
  globalPace: SessionGlobalPace;
  photoCountdown: NextPhotoSlotCountdown | null;
  myRaceStanding?: ParticipantStanding | null;
  myRaceRank?: number | null;
  finishersCount?: number;
  participantsCount?: number;
}

export function SessionProgressGauge({
  session,
  isCompleted,
  overallCompletionPct,
  completedChallengesCount,
  totalChallengeInstances,
  timePct,
  globalPace,
  photoCountdown,
  myRaceStanding,
  myRaceRank,
  finishersCount = 0,
  participantsCount = 1,
}: SessionProgressGaugeProps) {
  const isTimeRace = isTimeRaceSession(session);
  const hasTimeLimit = hasSessionTimeLimit(session);

  if (isTimeRace) {
    const myPct = myRaceStanding?.completionPct ?? overallCompletionPct;
    const myDone = myRaceStanding?.completedIndividual ?? 0;
    const myTotal = myRaceStanding?.totalIndividual ?? totalChallengeInstances;
    const myFinishSec =
      typeof myRaceStanding?.finishElapsedSeconds === 'number'
        ? myRaceStanding.finishElapsedSeconds
        : null;
    const remainingRunners = Math.max(0, participantsCount - finishersCount);

    return (
      <div className="space-y-2.5 pt-0.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-mono-num font-bold text-sage">{myPct}%</span>
            <span className="text-ink-secondary">
              ({myDone}/{myTotal} défi{myTotal > 1 ? 's' : ''})
            </span>
            {myFinishSec !== null ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-sage/40 bg-sage-soft px-2 py-0.5 font-mono-num text-[11px] font-bold text-sage">
                <CheckCircle2 className="h-3 w-3 shrink-0" />
                Terminé en {formatRaceTime(myFinishSec)}
                {myRaceRank ? ` · #${myRaceRank}` : ''}
              </span>
            ) : (
              myRaceRank &&
              participantsCount > 1 && (
                <span className="inline-flex items-center gap-1 font-mono-num font-medium text-ink-secondary">
                  <Flag className="h-3 w-3 text-copper" />#{myRaceRank} en course
                </span>
              )
            )}
          </div>

          <div className="flex items-center gap-3 font-mono-num text-[11px] text-ink-muted">
            <span>
              {finishersCount}/{participantsCount} arrivé{finishersCount > 1 ? 's' : ''}
            </span>
            {hasTimeLimit && !isCompleted && <span>Limite {timePct}%</span>}
          </div>
        </div>

        <div className="relative h-2 w-full rounded-full bg-surface-elevated">
          <div
            className="h-full rounded-full bg-sage transition-all duration-500"
            style={{ width: `${myPct}%` }}
          />
          {hasTimeLimit && !isCompleted && (
            <span
              title={`Repère limite de temps : ${timePct}%`}
              aria-hidden="true"
              className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-ink"
              style={{ left: `calc(${timePct}% - 1px)` }}
            />
          )}
        </div>

        {myFinishSec !== null && !isCompleted && remainingRunners > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sage/35 bg-sage-soft/60 px-3 py-2 text-xs text-ink">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-sage" />
              Chrono figé à <strong className="font-mono-num text-sage">{formatRaceTime(myFinishSec)}</strong>
              {myRaceRank ? ` (#${myRaceRank} provisoire)` : ''}
            </span>
            <span className="text-[11px] text-ink-secondary">
              En attente de {remainingRunners} ami{remainingRunners > 1 ? 's' : ''} en course
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 pt-0.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-mono-num font-bold text-sage">{overallCompletionPct}%</span>
          <span className="text-ink-secondary">
            ({completedChallengesCount}/{totalChallengeInstances} défis)
          </span>
          {!isCompleted && (
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                globalPace.status === 'ahead' || globalPace.status === 'completed'
                  ? 'text-sage'
                  : globalPace.status === 'behind'
                    ? 'text-copper'
                    : 'text-ink-secondary'
              }`}
            >
              <TrendingUp className="h-3 w-3" />
              {globalPace.label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono-num text-[11px] text-ink-muted">
          <span>Temps {timePct}%</span>
          {!isCompleted &&
            photoCountdown &&
            photoCountdown.currentSlotFilled &&
            photoCountdown.nextSlot !== null &&
            photoCountdown.secondsUntilNextSlot !== null && (
              <span className="inline-flex items-center gap-1 text-ink-secondary">
                <Camera className="h-3 w-3 text-ink-muted" />
                H{photoCountdown.nextSlot} dans{' '}
                {formatHumanDuration(Math.max(60, photoCountdown.secondsUntilNextSlot))}
              </span>
            )}
        </div>
      </div>

      <div className="relative h-2 w-full rounded-full bg-surface-elevated">
        <div
          className="h-full rounded-full bg-sage transition-all duration-500"
          style={{ width: `${overallCompletionPct}%` }}
        />
        {!isCompleted && (
          <span
            title={`Repère temps écoulé : ${timePct}%`}
            aria-hidden="true"
            className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-ink"
            style={{ left: `calc(${timePct}% - 1px)` }}
          />
        )}
      </div>
    </div>
  );
}
