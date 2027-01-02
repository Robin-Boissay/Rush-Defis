import type {
  Challenge,
  CreateChallengeDraft,
  CreateSessionInput,
  SessionBundle,
  SessionMode,
  SessionRankingRule,
} from '../types';
import { isTimeRaceSession } from './stats';

export interface SessionFormDraft {
  title: string;
  description: string;
  mode: SessionMode;
  ranking_rule: SessionRankingRule;
  hours: number;
  minutes: number;
  duration_seconds: number;
  invitedFriendIds: string[];
  teamAssignments: Record<string, string>;
  challenges: CreateChallengeDraft[];
}

export interface DuplicateSessionOptions {
  title?: string;
  includeParticipants?: boolean;
  isTemplate?: boolean;
}

/**
 * Convertit un défi persisté en brouillon de création indépendant (sans id/session_id).
 */
export function challengeToDraft(challenge: Challenge): CreateChallengeDraft {
  return {
    exercise_id: challenge.exercise_id ?? null,
    title: challenge.title,
    category: challenge.category,
    scope: challenge.scope,
    type: challenge.type,
    target_value: challenge.target_value,
    unit: challenge.unit,
    quick_steps: [...challenge.quick_steps],
    points: challenge.points,
    interval_minutes: challenge.interval_minutes,
  };
}

/**
 * Convertit un SessionBundle (session passée ou modèle) en état pré-rempli
 * pour le formulaire de création de session.
 */
export function sessionBundleToDraft(
  bundle: SessionBundle,
  currentUserId: string,
  acceptedFriendIds?: ReadonlySet<string>,
): SessionFormDraft {
  const { session, participants, challenges } = bundle;
  const isRace = isTimeRaceSession(session);
  const rankingRule: SessionRankingRule = isRace ? 'time' : 'points';
  const safeDuration =
    isRace && session.duration_seconds <= 0
      ? 0
      : Math.max(60, Math.floor(session.duration_seconds));
  const hours = Math.floor(safeDuration / 3600);
  const minutes = Math.floor((safeDuration % 3600) / 60);

  const invitedFriendIds: string[] = [];
  const teamAssignments: Record<string, string> = {};

  for (const participant of participants) {
    if (participant.user_id === currentUserId) {
      if (session.mode === 'competitive_teams' && participant.team_name) {
        teamAssignments[participant.user_id] = participant.team_name;
      }
      continue;
    }

    const canSelect = acceptedFriendIds ? acceptedFriendIds.has(participant.user_id) : true;
    if (canSelect && !invitedFriendIds.includes(participant.user_id)) {
      invitedFriendIds.push(participant.user_id);
      if (session.mode === 'competitive_teams' && participant.team_name) {
        teamAssignments[participant.user_id] = participant.team_name;
      }
    }
  }

  const sortedChallenges = [...challenges]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(challengeToDraft);

  return {
    title: session.title,
    description: session.description ?? '',
    mode: session.mode,
    ranking_rule: rankingRule,
    hours,
    minutes,
    duration_seconds: safeDuration,
    invitedFriendIds,
    teamAssignments,
    challenges: sortedChallenges,
  };
}

/**
 * Construit le payload CreateSessionInput pour dupliquer une session existante.
 */
export function buildDuplicateSessionInput(
  source: SessionBundle,
  hostId: string,
  options?: DuplicateSessionOptions,
): CreateSessionInput {
  const includeParticipants = Boolean(options?.includeParticipants);
  const invitedFriendIds = includeParticipants
    ? Array.from(
        new Set(source.participants.filter((p) => p.user_id !== hostId).map((p) => p.user_id)),
      )
    : [];

  let teamAssignments: Record<string, string> | undefined;
  if (source.session.mode === 'competitive_teams') {
    const map: Record<string, string> = {};
    for (const participant of source.participants) {
      if ((participant.user_id === hostId || includeParticipants) && participant.team_name) {
        map[participant.user_id] = participant.team_name;
      }
    }
    if (Object.keys(map).length > 0) {
      teamAssignments = map;
    }
  }

  const sortedChallenges = [...source.challenges]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(challengeToDraft);

  return {
    title: options?.title?.trim() || source.session.title,
    description: source.session.description ?? undefined,
    mode: source.session.mode,
    ranking_rule: isTimeRaceSession(source.session) ? 'time' : 'points',
    duration_seconds: source.session.duration_seconds,
    invited_friend_ids: invitedFriendIds,
    team_assignments: teamAssignments,
    challenges: sortedChallenges,
    is_template: Boolean(options?.isTemplate),
  };
}

/**
 * Filtre les modèles de l'utilisateur et les trie du plus récent au plus ancien.
 */
export function sortUserTemplates(bundles: SessionBundle[], userId: string): SessionBundle[] {
  return bundles
    .filter((b) => b.session.host_id === userId && Boolean(b.session.is_template))
    .sort(
      (a, b) => new Date(b.session.created_at).getTime() - new Date(a.session.created_at).getTime(),
    );
}

export type QuickStartTab = 'presets' | 'templates';

/**
 * Détermine l'onglet actif à l'ouverture du panneau Lancement express :
 * - si l'utilisateur a choisi un onglet manuellement -> cet onglet
 * - sinon, s'il a au moins un modèle favori enregistré -> « templates »
 * - sinon -> « presets » (les 3 presets prêts à jouer de l'application)
 */
export function resolveQuickStartTab(
  customTemplatesCount: number,
  manualTab: QuickStartTab | null,
): QuickStartTab {
  if (manualTab !== null) return manualTab;
  return customTemplatesCount > 0 ? 'templates' : 'presets';
}
