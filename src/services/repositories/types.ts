import type { CompressedImage } from '../../lib/imageCompression';
import type { DuplicateSessionOptions } from '../../lib/templates';
import type {
  CreateChallengeDraft,
  CreateSessionInput,
  ExerciseDefinition,
  FeaturedHighlight,
  FriendProfileOverview,
  FriendsLeagueData,
  Friendship,
  LeaguePeriod,
  Profile,
  ProgressLog,
  ReactionEmoji,
  Session,
  SessionBundle,
  SessionMode,
  SessionRankingRule,
  SessionSummary,
} from '../../types';

export type SessionStatusAction = 'start' | 'pause' | 'resume' | 'complete';

export interface SessionDetailsUpdate {
  title: string;
  description?: string | null;
  duration_seconds: number;
}

export interface AddProgressLogParams {
  sessionId: string;
  challengeId: string;
  userId: string;
  deltaValue: number;
  slotIndex?: number | null;
  note?: string | null;
  compressedPhoto?: CompressedImage | null;
  sessionElapsedSeconds?: number | null;
}

export interface ToggleLogReactionParams {
  sessionId: string;
  logId: string;
  userId: string;
  emoji: ReactionEmoji;
}

export interface DataRepository {
  // Photos
  refreshSignedPhotoUrl(photoPath: string): Promise<string | null>;

  // Auth & Profile
  getCurrentProfile(): Promise<Profile | null>;
  signInWithGoogle(): Promise<void>;
  signInAsGuest(displayName: string): Promise<Profile>;
  linkGoogleAccount(): Promise<void>;
  signOut(): Promise<void>;
  updateProfile(userId: string, displayName: string): Promise<Profile>;
  updateAvatar(userId: string, avatar: CompressedImage | string | null): Promise<Profile>;
  updateFeaturedHighlights(userId: string, highlights: FeaturedHighlight[]): Promise<Profile>;

  // Friends
  listFriendships(userId: string): Promise<Friendship[]>;
  sendFriendRequest(userId: string, friendCode: string): Promise<void>;
  sendFriendRequestById(userId: string, targetUserId: string): Promise<void>;
  respondFriendRequest(friendshipId: string, accept: boolean): Promise<void>;
  removeFriendship(friendshipId: string): Promise<void>;
  getFriendProfileOverview(
    viewerUserId: string,
    friendUserId: string,
  ): Promise<FriendProfileOverview>;
  getFriendsLeague(userId: string, period: LeaguePeriod): Promise<FriendsLeagueData>;

  // Sessions
  listMySessions(userId: string): Promise<SessionBundle[]>;
  listSessionSummaries(userId: string): Promise<SessionSummary[]>;
  getSessionBundle(sessionId: string): Promise<SessionBundle | null>;
  createSession(hostId: string, input: CreateSessionInput): Promise<Session>;
  setSessionTemplate(sessionId: string, isTemplate: boolean): Promise<void>;
  listMyTemplates(userId: string): Promise<SessionBundle[]>;
  duplicateSession(
    sourceSessionId: string,
    hostId: string,
    options?: DuplicateSessionOptions,
  ): Promise<Session>;
  joinSessionByCode(userId: string, inviteCode: string, teamName?: string): Promise<string>;
  updateSessionStatus(session: Session, action: SessionStatusAction): Promise<void>;
  autoCompleteSession(sessionId: string): Promise<{ session: Session; transitioned: boolean }>;
  updateSessionDetails(session: Session, updates: SessionDetailsUpdate): Promise<void>;
  updateSessionMode(
    sessionId: string,
    mode: SessionMode,
    rankingRule?: SessionRankingRule,
  ): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;

  // Challenges
  addChallengeToSession(
    sessionId: string,
    draft: CreateChallengeDraft,
    sortOrder: number,
  ): Promise<void>;
  updateChallenge(challengeId: string, draft: CreateChallengeDraft): Promise<void>;
  deleteChallenge(challengeId: string): Promise<void>;
  reorderChallenges(sessionId: string, orderedChallengeIds: string[]): Promise<void>;

  // Participants
  addParticipantToSession(
    sessionId: string,
    userId: string,
    teamName?: string | null,
  ): Promise<void>;
  updateParticipantTeam(participantId: string, teamName: string | null): Promise<void>;
  removeParticipantFromSession(participantId: string): Promise<void>;

  // Progress logs & reactions
  addProgressLog(params: AddProgressLogParams): Promise<ProgressLog>;
  undoProgressLog(logId: string): Promise<void>;
  toggleLogReaction(params: ToggleLogReactionParams): Promise<'added' | 'removed'>;

  // Realtime
  subscribeSession(sessionId: string, onChange: () => void): () => void;

  // Exercises catalog
  getExercises(): Promise<ExerciseDefinition[]>;
}
