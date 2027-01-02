import type { CompressedImage } from '../lib/imageCompression';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { DuplicateSessionOptions } from '../lib/templates';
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
  Session,
  SessionBundle,
  SessionMode,
  SessionRankingRule,
  SessionSummary,
} from '../types';
import { demoRepository } from './repositories/demoRepository';
import { supabaseRepository } from './repositories/supabaseRepository';
import type {
  AddProgressLogParams,
  DataRepository,
  SessionDetailsUpdate,
  SessionStatusAction,
  ToggleLogReactionParams,
} from './repositories/types';

export type {
  AddProgressLogParams,
  DataRepository,
  SessionDetailsUpdate,
  SessionStatusAction,
  ToggleLogReactionParams,
};

const activeRepository: DataRepository =
  isSupabaseConfigured && supabase ? supabaseRepository : demoRepository;

export const dataService = {
  isDemoMode: !isSupabaseConfigured,

  refreshSignedPhotoUrl(photoPath: string): Promise<string | null> {
    return activeRepository.refreshSignedPhotoUrl(photoPath);
  },

  // ======================== AUTH & PROFILE ========================
  getCurrentProfile(): Promise<Profile | null> {
    return activeRepository.getCurrentProfile();
  },

  signInWithGoogle(): Promise<void> {
    return activeRepository.signInWithGoogle();
  },

  signInAsGuest(displayName: string): Promise<Profile> {
    return activeRepository.signInAsGuest(displayName);
  },

  linkGoogleAccount(): Promise<void> {
    return activeRepository.linkGoogleAccount();
  },

  signOut(): Promise<void> {
    return activeRepository.signOut();
  },

  updateProfile(userId: string, displayName: string): Promise<Profile> {
    return activeRepository.updateProfile(userId, displayName);
  },

  updateAvatar(userId: string, avatar: CompressedImage | string | null): Promise<Profile> {
    return activeRepository.updateAvatar(userId, avatar);
  },

  updateFeaturedHighlights(userId: string, highlights: FeaturedHighlight[]): Promise<Profile> {
    return activeRepository.updateFeaturedHighlights(userId, highlights);
  },

  // ======================== FRIENDS ========================
  listFriendships(userId: string): Promise<Friendship[]> {
    return activeRepository.listFriendships(userId);
  },

  sendFriendRequest(userId: string, friendCode: string): Promise<void> {
    return activeRepository.sendFriendRequest(userId, friendCode);
  },

  sendFriendRequestById(userId: string, targetUserId: string): Promise<void> {
    return activeRepository.sendFriendRequestById(userId, targetUserId);
  },

  respondFriendRequest(friendshipId: string, accept: boolean): Promise<void> {
    return activeRepository.respondFriendRequest(friendshipId, accept);
  },

  removeFriendship(friendshipId: string): Promise<void> {
    return activeRepository.removeFriendship(friendshipId);
  },

  getFriendProfileOverview(
    viewerUserId: string,
    friendUserId: string,
  ): Promise<FriendProfileOverview> {
    return activeRepository.getFriendProfileOverview(viewerUserId, friendUserId);
  },

  getFriendsLeague(userId: string, period: LeaguePeriod): Promise<FriendsLeagueData> {
    return activeRepository.getFriendsLeague(userId, period);
  },

  // ======================== SESSIONS ========================
  listMySessions(userId: string): Promise<SessionBundle[]> {
    return activeRepository.listMySessions(userId);
  },

  listSessionSummaries(userId: string): Promise<SessionSummary[]> {
    return activeRepository.listSessionSummaries(userId);
  },

  getSessionBundle(sessionId: string): Promise<SessionBundle | null> {
    return activeRepository.getSessionBundle(sessionId);
  },

  createSession(hostId: string, input: CreateSessionInput): Promise<Session> {
    return activeRepository.createSession(hostId, input);
  },

  setSessionTemplate(sessionId: string, isTemplate: boolean): Promise<void> {
    return activeRepository.setSessionTemplate(sessionId, isTemplate);
  },

  listMyTemplates(userId: string): Promise<SessionBundle[]> {
    return activeRepository.listMyTemplates(userId);
  },

  duplicateSession(
    sourceSessionId: string,
    hostId: string,
    options?: DuplicateSessionOptions,
  ): Promise<Session> {
    return activeRepository.duplicateSession(sourceSessionId, hostId, options);
  },

  joinSessionByCode(userId: string, inviteCode: string, teamName?: string): Promise<string> {
    return activeRepository.joinSessionByCode(userId, inviteCode, teamName);
  },

  updateSessionStatus(session: Session, action: SessionStatusAction): Promise<void> {
    return activeRepository.updateSessionStatus(session, action);
  },

  autoCompleteSession(sessionId: string): Promise<{ session: Session; transitioned: boolean }> {
    return activeRepository.autoCompleteSession(sessionId);
  },

  addChallengeToSession(
    sessionId: string,
    draft: CreateChallengeDraft,
    sortOrder: number,
  ): Promise<void> {
    return activeRepository.addChallengeToSession(sessionId, draft, sortOrder);
  },

  updateChallenge(challengeId: string, draft: CreateChallengeDraft): Promise<void> {
    return activeRepository.updateChallenge(challengeId, draft);
  },

  deleteChallenge(challengeId: string): Promise<void> {
    return activeRepository.deleteChallenge(challengeId);
  },

  reorderChallenges(sessionId: string, orderedChallengeIds: string[]): Promise<void> {
    return activeRepository.reorderChallenges(sessionId, orderedChallengeIds);
  },

  addParticipantToSession(
    sessionId: string,
    userId: string,
    teamName?: string | null,
  ): Promise<void> {
    return activeRepository.addParticipantToSession(sessionId, userId, teamName);
  },

  updateParticipantTeam(participantId: string, teamName: string | null): Promise<void> {
    return activeRepository.updateParticipantTeam(participantId, teamName);
  },

  removeParticipantFromSession(participantId: string): Promise<void> {
    return activeRepository.removeParticipantFromSession(participantId);
  },

  updateSessionMode(
    sessionId: string,
    mode: SessionMode,
    rankingRule?: SessionRankingRule,
  ): Promise<void> {
    return activeRepository.updateSessionMode(sessionId, mode, rankingRule);
  },

  updateSessionDetails(session: Session, updates: SessionDetailsUpdate): Promise<void> {
    return activeRepository.updateSessionDetails(session, updates);
  },

  deleteSession(sessionId: string): Promise<void> {
    return activeRepository.deleteSession(sessionId);
  },

  // ======================== PROGRESS LOGS & PHOTOS ========================
  addProgressLog(params: AddProgressLogParams): Promise<ProgressLog> {
    return activeRepository.addProgressLog(params);
  },

  undoProgressLog(logId: string): Promise<void> {
    return activeRepository.undoProgressLog(logId);
  },

  toggleLogReaction(params: ToggleLogReactionParams): Promise<'added' | 'removed'> {
    return activeRepository.toggleLogReaction(params);
  },

  // ======================== REALTIME ========================
  subscribeSession(sessionId: string, onChange: () => void): () => void {
    return activeRepository.subscribeSession(sessionId, onChange);
  },

  // ======================== EXERCISES CATALOG ========================
  getExercises(): Promise<ExerciseDefinition[]> {
    return activeRepository.getExercises();
  },
};
