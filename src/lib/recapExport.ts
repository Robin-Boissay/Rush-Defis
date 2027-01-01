import type { SessionBundle, SessionMode, SessionSummary } from '../types';
import {
  computeSessionBadges,
  computeStandings,
  getActiveLogs,
  getChallengePooledValue,
  getCompletionRatio,
  getEffectiveChallengeTarget,
  getParticipantName,
  getSessionElapsedSeconds,
} from './stats';
import { formatChallengeValue, formatHumanDuration } from './format';

const MODE_LABELS: Record<SessionMode, string> = {
  coop: 'Coopératif',
  competitive_solo: 'Compétitif Solo',
  competitive_teams: 'Compétitif Équipes',
};

const MEDALS = ['🥇', '🥈', '🥉'];

export function buildSessionTextRecap(bundle: SessionBundle): string {
  const { session, participants, challenges } = bundle;
  const standings = computeStandings(bundle);
  const badges = computeSessionBadges(bundle);
  const elapsed = getSessionElapsedSeconds(session);
  const activeLogs = getActiveLogs(bundle.logs);
  const photosCount = activeLogs.filter((l) => Boolean(l.photo_path || l.photo_url)).length;

  const lines: string[] = [];
  lines.push(`⚡ RushDéfis — ${session.title}`);
  lines.push(
    `Mode : ${MODE_LABELS[session.mode]} · Durée : ${formatHumanDuration(elapsed)} / ${formatHumanDuration(session.duration_seconds)}`,
  );
  lines.push(
    `Résultat global : ${standings.overallCompletionPct}% (${standings.completedChallengesCount}/${standings.totalChallengeInstances} objectifs validés${photosCount > 0 ? ` · ${photosCount} photo${photosCount > 1 ? 's' : ''}` : ''})`,
  );

  if (session.mode === 'competitive_teams' && standings.teams.length > 0) {
    lines.push('');
    lines.push('🏆 Classement Équipes :');
    standings.teams.forEach((team, idx) => {
      const prefix = MEDALS[idx] || `#${idx + 1}`;
      lines.push(`  ${prefix} ${team.teamName} — ${team.points} pts (${team.completionPct}%)`);
    });
  }

  if (standings.participants.length > 0) {
    lines.push('');
    lines.push('👥 Podium Joueurs :');
    standings.participants.forEach((p, idx) => {
      const prefix = MEDALS[idx] || `#${idx + 1}`;
      const details: string[] = [];
      if (p.repsTotal > 0) details.push(`${Math.round(p.repsTotal)} reps`);
      if (p.timerSecondsTotal > 0) details.push(`${formatHumanDuration(p.timerSecondsTotal)} chrono`);
      const extra = details.length > 0 ? ` (${details.join(' · ')})` : '';
      lines.push(`  ${prefix} ${p.profile.display_name} — ${p.points} pts${extra}`);
    });
  }

  if (badges.length > 0) {
    lines.push('');
    lines.push('🎖️ Trophées :');
    for (const badge of badges) {
      lines.push(`  • ${badge.title} : ${badge.userName} (${badge.metricLabel})`);
    }
  }

  if (challenges.length > 0) {
    lines.push('');
    lines.push('📋 Défis :');
    for (const ch of challenges) {
      const val = getChallengePooledValue(ch, activeLogs);
      const target = getEffectiveChallengeTarget(ch, session.mode, participants.length);
      const done = getCompletionRatio(val, target) >= 1;
      const mark = done ? '✅' : '▫️';
      const progress =
        ch.type === 'boolean'
          ? done
            ? 'Validé'
            : 'Non validé'
          : `${formatChallengeValue(ch.type, val, '')} / ${formatChallengeValue(ch.type, target, ch.unit)}`;
      lines.push(`  ${mark} ${ch.title} : ${progress}`);
    }
  }

  return lines.join('\n');
}

function escapeCsvField(raw: string | number | null | undefined): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSessionLogsCsv(bundle: SessionBundle): string {
  const activeLogs = getActiveLogs(bundle.logs).sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  const challengeMap = new Map(bundle.challenges.map((c) => [c.id, c]));
  const teamMap = new Map(bundle.participants.map((p) => [p.user_id, p.team_name || '']));

  const header = [
    'Date (ISO)',
    'Joueur',
    'Équipe',
    'Défi',
    'Catégorie',
    'Type',
    'Valeur',
    'Unité',
    'Créneau photo',
    'Note',
  ];

  const rows = activeLogs.map((log) => {
    const ch = challengeMap.get(log.challenge_id);
    const playerName = getParticipantName(bundle.participants, log.user_id);
    const unit = ch?.type === 'timer' ? 'secondes' : ch?.unit || '';
    return [
      log.created_at,
      playerName,
      teamMap.get(log.user_id) || '',
      ch?.title || log.challenge_id,
      ch?.category || '',
      ch?.type || '',
      log.delta_value,
      unit,
      log.slot_index !== null ? `H${log.slot_index}` : '',
      log.note || '',
    ].map(escapeCsvField);
  });

  // BOM UTF-8 pour ouverture directe sans problème d'accents dans Excel
  return `\uFEFF${[header.map(escapeCsvField).join(','), ...rows.map((r) => r.join(','))].join('\r\n')}`;
}

export function buildCsvFilename(sessionTitle: string): string {
  const slug = sessionTitle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `rushdefis-${slug || 'session'}-journal.csv`;
}

export type HistorySortKey =
  | 'newest'
  | 'oldest'
  | 'completion_desc'
  | 'duration_desc'
  | 'photos_desc';

export interface HistoryFilterOptions {
  searchQuery: string;
  modeFilter: 'all' | SessionMode;
  friendFilter: string;
  templatesOnly: boolean;
  sortBy: HistorySortKey;
}

export function filterAndSortHistory(
  bundles: SessionBundle[],
  options: HistoryFilterOptions,
): SessionBundle[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = bundles.filter((b) => {
    if (options.modeFilter !== 'all' && b.session.mode !== options.modeFilter) return false;
    if (
      options.friendFilter !== 'all' &&
      !b.participants.some((p) => p.user_id === options.friendFilter)
    ) {
      return false;
    }
    if (options.templatesOnly && !b.session.is_template) return false;
    if (query) {
      const hay = [
        b.session.title,
        b.session.description || '',
        b.session.invite_code,
        ...b.challenges.map((c) => c.title),
        ...b.participants.map((p) => p.profile?.display_name || ''),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const dateOf = (b: SessionBundle) =>
    new Date(b.session.started_at || b.session.created_at).getTime();

  return [...filtered].sort((a, b) => {
    switch (options.sortBy) {
      case 'oldest':
        return dateOf(a) - dateOf(b);
      case 'completion_desc':
        return (
          computeStandings(b).overallCompletionPct - computeStandings(a).overallCompletionPct ||
          dateOf(b) - dateOf(a)
        );
      case 'duration_desc':
        return (
          getSessionElapsedSeconds(b.session) - getSessionElapsedSeconds(a.session) ||
          dateOf(b) - dateOf(a)
        );
      case 'photos_desc': {
        const photosA = getActiveLogs(a.logs).filter((l) => Boolean(l.photo_path || l.photo_url)).length;
        const photosB = getActiveLogs(b.logs).filter((l) => Boolean(l.photo_path || l.photo_url)).length;
        return photosB - photosA || dateOf(b) - dateOf(a);
      }
      case 'newest':
      default:
        return dateOf(b) - dateOf(a);
    }
  });
}

export function filterAndSortSessionSummaries(
  summaries: SessionSummary[],
  options: HistoryFilterOptions,
): SessionSummary[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = summaries.filter((s) => {
    if (options.modeFilter !== 'all' && s.session.mode !== options.modeFilter) return false;
    if (
      options.friendFilter !== 'all' &&
      !s.participants.some((p) => p.user_id === options.friendFilter)
    ) {
      return false;
    }
    if (options.templatesOnly && !s.session.is_template) return false;
    if (query) {
      const hay = [
        s.session.title,
        s.session.description || '',
        s.session.invite_code,
        ...s.challengeTitles,
        ...s.participants.map((p) => p.profile?.display_name || ''),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const dateOf = (s: SessionSummary) =>
    new Date(s.session.started_at || s.session.created_at).getTime();

  return [...filtered].sort((a, b) => {
    switch (options.sortBy) {
      case 'oldest':
        return dateOf(a) - dateOf(b);
      case 'completion_desc':
        return b.overallCompletionPct - a.overallCompletionPct || dateOf(b) - dateOf(a);
      case 'duration_desc':
        return (
          getSessionElapsedSeconds(b.session) - getSessionElapsedSeconds(a.session) ||
          dateOf(b) - dateOf(a)
        );
      case 'photos_desc':
        return b.photoCount - a.photoCount || dateOf(b) - dateOf(a);
      case 'newest':
      default:
        return dateOf(b) - dateOf(a);
    }
  });
}
