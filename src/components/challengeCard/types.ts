import type { Challenge, ProgressLog, Session, SessionParticipant } from '../../types';
import type { CompressedImage } from '../../lib/imageCompression';
import type { PersistedStopwatch } from '../../lib/stopwatch';
import {
  computeChallengeTargetPace,
  getChallengePooledValue,
  getCompletionRatio,
  getEffectiveChallengeTarget,
  getSessionElapsedSeconds,
  getSessionRemainingSeconds,
  getUserContributionForChallenge,
  hasSessionTimeLimit,
  isPooledPerPersonChallenge,
  isTimeRaceSession,
  type ChallengeTargetPace,
} from '../../lib/stats';

export interface ChallengeContribution {
  userId: string;
  name: string;
  value: number;
}

export interface ChallengeLogParams {
  challenge: Challenge;
  deltaValue: number;
  slotIndex?: number | null;
  note?: string | null;
  compressedPhoto?: CompressedImage | null;
}

export interface ChallengeCardProps {
  session: Session;
  challenge: Challenge;
  participants: SessionParticipant[];
  logs: ProgressLog[];
  currentUserId: string;
  nowMs: number;
  disabled: boolean;
  manageMode?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onEdit?: (challenge: Challenge) => void;
  onDelete?: (challenge: Challenge) => void;
  onMoveUp?: (challenge: Challenge) => void;
  onMoveDown?: (challenge: Challenge) => void;
  onLog: (params: ChallengeLogParams) => Promise<void>;
  onUndo: (log: ProgressLog) => Promise<void>;
  onCollapseCompact?: () => void;
}

export interface ChallengeStopwatchController {
  swState: PersistedStopwatch;
  swRunning: boolean;
  swSeconds: number;
  beepFlash: boolean;
  focusOpen: boolean;
  setFocusOpen: (open: boolean) => void;
  wakeLockActive: boolean;
  handleToggle: () => void;
  handleReset: () => void;
  handleSave: () => Promise<void>;
  handleBeepIntervalChange: (intervalBeepSeconds: number) => void;
}

/**
 * Indique si un défi accuse un retard par rapport au temps écoulé (ou entre dans la dernière heure).
 * Utilisé pour n'afficher le rythme conseillé sur la carte principale que comme signal d'alerte utile.
 */
export function isChallengeBehindSchedule(
  session: Session,
  completionRatio: number,
  nowMs = Date.now(),
): boolean {
  if (session.status !== 'active') return false;
  if (!hasSessionTimeLimit(session)) return false;
  if (!Number.isFinite(completionRatio) || completionRatio >= 1) return false;
  const elapsed = getSessionElapsedSeconds(session, nowMs);
  if (elapsed <= 0) return false;
  const duration = Math.max(1, session.duration_seconds);
  const remainingSeconds = Math.max(0, duration - elapsed);
  const isUnderOneHour = remainingSeconds > 0 && remainingSeconds < 3600;
  return completionRatio + 0.05 < elapsed / duration || isUnderOneHour;
}

export interface ChallengeCardMetrics {
  scopedParticipants: SessionParticipant[];
  isPooledPerPerson: boolean;
  isSharedGoal: boolean;
  effectiveTarget: number;
  currentVal: number;
  myPersonalVal: number;
  ratio: number;
  pct: number;
  isDone: boolean;
  targetPace: ChallengeTargetPace | null;
  isBehindSchedule: boolean;
  showPaceAlert: boolean;
  contributions: ChallengeContribution[];
  hasContributions: boolean;
  myLastLog: ProgressLog | undefined;
}

export function computeChallengeCardMetrics(params: {
  session: Session;
  challenge: Challenge;
  participants: SessionParticipant[];
  logs: ProgressLog[];
  currentUserId: string;
  nowMs: number;
}): ChallengeCardMetrics {
  const { session, challenge, participants, logs, currentUserId, nowMs } = params;

  const isTimeRace = isTimeRaceSession(session);
  const myParticipant = participants.find((p) => p.user_id === currentUserId);
  const scopedParticipants =
    session.mode === 'competitive_teams' && myParticipant?.team_name
      ? participants.filter((p) => p.team_name === myParticipant.team_name)
      : participants;
  const scopedMemberIds =
    session.mode === 'competitive_teams' && myParticipant?.team_name
      ? new Set(scopedParticipants.map((p) => p.user_id))
      : undefined;

  const isPooledPerPerson = isPooledPerPersonChallenge(challenge, session.mode);
  const isSharedGoal = !isTimeRace && (challenge.scope === 'collective' || isPooledPerPerson);
  const effectiveTarget = getEffectiveChallengeTarget(
    challenge,
    session.mode,
    scopedParticipants.length,
  );

  const isIndividualView =
    (session.mode === 'competitive_solo' && challenge.scope === 'individual') ||
    (isTimeRace && challenge.type !== 'photo_periodic');
  const currentVal = isIndividualView
    ? getUserContributionForChallenge(challenge, logs, currentUserId)
    : getChallengePooledValue(challenge, logs, scopedMemberIds);

  const myPersonalVal = getUserContributionForChallenge(challenge, logs, currentUserId);
  const ratio = getCompletionRatio(currentVal, effectiveTarget);
  const pct = Math.round(ratio * 100);
  const isDone = ratio >= 1;

  const remainingSeconds = hasSessionTimeLimit(session)
    ? getSessionRemainingSeconds(session, nowMs)
    : 0;
  const targetPace = computeChallengeTargetPace({
    challenge,
    currentValue: currentVal,
    effectiveTarget,
    remainingSeconds,
    sessionStatus: session.status,
    groupSize: isSharedGoal ? scopedParticipants.length : 1,
  });

  const isBehindSchedule = isChallengeBehindSchedule(session, ratio, nowMs);
  const showPaceAlert = Boolean(targetPace && isBehindSchedule);

  const contributions: ChallengeContribution[] = scopedParticipants
    .map((p) => ({
      userId: p.user_id,
      name: p.user_id === currentUserId ? 'Toi' : p.profile?.display_name.split(' ')[0] || 'Ami',
      value: getUserContributionForChallenge(challenge, logs, p.user_id),
    }))
    .filter((c) => c.value > 0 || c.userId === currentUserId)
    .sort((a, b) => b.value - a.value);

  const hasContributions =
    challenge.type !== 'boolean' &&
    session.mode !== 'competitive_solo' &&
    (myPersonalVal > 0 || contributions.some((c) => c.value > 0));

  const myLastLog = logs
    .filter((l) => !l.deleted_at && l.challenge_id === challenge.id && l.user_id === currentUserId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

  return {
    scopedParticipants,
    isPooledPerPerson,
    isSharedGoal,
    effectiveTarget,
    currentVal,
    myPersonalVal,
    ratio,
    pct,
    isDone,
    targetPace,
    isBehindSchedule,
    showPaceAlert,
    contributions,
    hasContributions,
    myLastLog,
  };
}
