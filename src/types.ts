export type SessionMode = 'coop' | 'competitive_solo' | 'competitive_teams';
export type SessionRankingRule = 'points' | 'time';
export type SessionStatus = 'waiting' | 'active' | 'paused' | 'completed';
export type ChallengeScope = 'collective' | 'individual';
export type ChallengeType = 'boolean' | 'counter' | 'timer' | 'photo_periodic';
export type FriendshipStatus = 'pending' | 'accepted';

export type FeaturedHighlightKind = 'stat' | 'achievement';

export interface FeaturedHighlight {
  kind: FeaturedHighlightKind;
  id: string;
}

export type AvatarMonogramToken =
  | 'monogram:ink'
  | 'monogram:copper'
  | 'monogram:sage'
  | 'monogram:steel'
  | 'monogram:coral';

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  friend_code: string;
  email?: string;
  is_guest?: boolean;
  featured_highlights?: FeaturedHighlight[];
  created_at: string;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
  friend?: Profile;
}

export interface Session {
  id: string;
  host_id: string;
  title: string;
  description: string | null;
  mode: SessionMode;
  ranking_rule?: SessionRankingRule;
  status: SessionStatus;
  duration_seconds: number;
  started_at: string | null;
  paused_at: string | null;
  ended_at: string | null;
  elapsed_seconds_before_pause: number;
  invite_code: string;
  is_template: boolean;
  created_at: string;
}

export interface SessionParticipant {
  id: string;
  session_id: string;
  user_id: string;
  team_name: string | null;
  role: 'host' | 'member';
  joined_at: string;
  profile?: Profile;
}

export interface ExerciseDefinition {
  id: string;
  name: string;
  default_unit: string;
  default_type: 'counter' | 'timer';
  default_quick_steps: number[];
  aliases: string[];
  sort_order: number;
  created_at?: string;
}

export interface Challenge {
  id: string;
  session_id: string;
  exercise_id: string | null;
  title: string;
  category: 'sport' | 'gaming' | 'fun' | 'other';
  scope: ChallengeScope;
  type: ChallengeType;
  target_value: number; // boolean=1, counter=target count, timer=target seconds, photo_periodic=slots count
  unit: string; // e.g., "pompes", "wins", "min", "photos"
  quick_steps: number[]; // e.g., [1, 5, 10, 25]
  points: number;
  interval_minutes: number | null; // for photo_periodic (e.g., 60)
  sort_order: number;
  created_at: string;
}

export interface ProgressLog {
  id: string;
  session_id: string;
  challenge_id: string;
  user_id: string;
  delta_value: number; // counter delta, seconds for timer, 1 for boolean/photo
  slot_index: number | null; // 1..N for photo_periodic
  note: string | null;
  photo_path: string | null; // Supabase storage path or local data URL in demo mode
  photo_url?: string | null; // resolved display URL
  session_elapsed_seconds?: number | null; // elapsed session seconds when logged (race clock)
  created_at: string;
  deleted_at: string | null;
}

export type ReactionEmoji = '🔥' | '💪' | '👏' | '🏆' | '😂';

export interface ProgressLogReaction {
  id: string;
  session_id: string;
  log_id: string;
  user_id: string;
  emoji: ReactionEmoji;
  created_at: string;
}

export interface SessionBundle {
  session: Session;
  participants: SessionParticipant[];
  challenges: Challenge[];
  logs: ProgressLog[];
  reactions?: ProgressLogReaction[];
}

export interface SessionSummary {
  session: Session;
  participants: SessionParticipant[];
  overallCompletionPct: number;
  completedChallengesCount: number;
  totalChallengeInstances: number;
  challengesCount: number;
  challengeTitles: string[];
  photoCount: number;
  activePhotoChallenges: Challenge[];
  filledPhotoSlotsByChallenge: Record<string, number[]>;
  mvpName?: string | null;
}

export interface CreateChallengeDraft {
  id?: string;
  exercise_id?: string | null;
  title: string;
  category: 'sport' | 'gaming' | 'fun' | 'other';
  scope: ChallengeScope;
  type: ChallengeType;
  target_value: number;
  unit: string;
  quick_steps: number[];
  points: number;
  interval_minutes: number | null;
}

export interface CreateSessionInput {
  title: string;
  description?: string;
  mode: SessionMode;
  ranking_rule?: SessionRankingRule;
  duration_seconds: number;
  invited_friend_ids: string[];
  team_assignments?: Record<string, string>; // user_id -> team_name
  challenges: CreateChallengeDraft[];
  is_template?: boolean;
}

export interface SessionBadge {
  id: string;
  title: string;
  description: string;
  icon: 'trophy' | 'flame' | 'timer' | 'zap' | 'camera' | 'crown';
  userId: string;
  userName: string;
  metricLabel: string;
}

export interface FriendExerciseTotal {
  key: string;
  exerciseId: string | null;
  label: string;
  kind: 'counter' | 'timer';
  unit: string;
  total: number;
}

export interface FriendAggregatedStats {
  totalSessions: number;
  completedSessions: number;
  groupSessionsCount: number;
  totalHoursPlayed: number;
  avgCompletionPct: number;
  totalActions: number;
  totalReps: number;
  totalPhotos: number;
  totalTimerSeconds: number;
  perfectSessionsCount: number;
  mvpWinsCount: number;
  totalsByUnit: { unit: string; total: number }[];
  totalsByExercise?: FriendExerciseTotal[];
}

export interface FriendProfileAchievement {
  id: string;
  title: string;
  description: string;
  tier: 'bronze' | 'silver' | 'gold' | 'diamond';
  current: number;
  target: number;
  progressPct: number;
  unlocked: boolean;
  progressLabel: string;
}

export interface SharedSessionSummary {
  session: Session;
  overallCompletionPct: number;
  participantCount: number;
  viewerPoints: number;
  friendPoints: number;
  viewerReps: number;
  friendReps: number;
  viewerRank: number | null;
  friendRank: number | null;
  mvpUserId: string | null;
  playedAt: string;
}

export interface FriendHeadToHeadSummary {
  sessionsTogether: number;
  completedTogether: number;
  avgCompletionTogether: number;
  viewerPointsTotal: number;
  friendPointsTotal: number;
  viewerRepsTotal: number;
  friendRepsTotal: number;
  viewerLeadCount: number;
  friendLeadCount: number;
  tiesCount: number;
  viewerMvpCount: number;
  friendMvpCount: number;
  lastPlayedAt: string | null;
}

export interface FriendProfileOverview {
  profile: Profile;
  isSelf: boolean;
  friendshipSince: string | null;
  stats: FriendAggregatedStats;
  achievements: FriendProfileAchievement[];
  headToHead: FriendHeadToHeadSummary;
  sharedSessions: SharedSessionSummary[];
}

export type LeaguePeriod = 'month' | 'all_time';
export type LeagueMetric = 'hours' | 'reps' | 'sessions' | 'streak';

export interface LeagueMemberRow {
  profile: Profile;
  isSelf: boolean;
  totalSessions: number;
  completedSessions: number;
  totalHoursPlayed: number;
  totalReps: number;
  totalActions: number;
  activeWeekStreak: number;
  mvpWinsCount: number;
  topExerciseLabel: string | null;
}

export interface FriendsLeagueData {
  period: LeaguePeriod;
  periodLabel: string;
  generatedAt: string;
  members: LeagueMemberRow[];
}

