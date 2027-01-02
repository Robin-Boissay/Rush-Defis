import type { Challenge, ProgressLog, Session, SessionParticipant } from '../../types';
import type { CompressedImage } from '../../lib/imageCompression';
import type { PersistedStopwatch } from '../../lib/stopwatch';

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
