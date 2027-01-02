import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Challenge, Profile, SessionBundle } from '../../types';
import {
  canLogProgressForSession,
  computeChallengeRatioForViewer,
  computeSessionGlobalPace,
  computeStandings,
  getActiveLogs,
  getCurrentPhotoSlot,
  getNextPhotoSlotCountdown,
  getSessionElapsedSeconds,
  getSessionRemainingSeconds,
  hasSessionTimeLimit,
  isTimeRaceSession,
  sortChallengesByCompletion,
} from '../../lib/stats';
import type { CategoryFilter, ScopeFilter, SessionTabKey } from './sessionControllerTypes';

export interface UseSessionDerivedStateParams {
  sessionId: string | undefined;
  bundle: SessionBundle | null;
  profile: Profile | null;
  nowMs: number;
  manageMode: boolean;
  setActiveTab: (tab: SessionTabKey) => void;
}

export function useSessionDerivedState({
  sessionId,
  bundle,
  profile,
  nowMs,
  manageMode,
  setActiveTab,
}: UseSessionDerivedStateParams) {
  const [filterScope, setFilterScope] = useState<ScopeFilter>('all');
  const [filterCategory, setFilterCategory] = useState<CategoryFilter>('all');
  const [showCompleted, setShowCompleted] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setFiltersOpen(false);
    setShowCompleted(false);
    setFilterScope('all');
    setFilterCategory('all');
    setSearchQuery('');
  }, [sessionId]);

  const challengeCompletionMap = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!bundle || !profile) return map;
    for (const ch of bundle.challenges) {
      map.set(ch.id, computeChallengeRatioForViewer(bundle, ch, profile.id) >= 1);
    }
    return map;
  }, [bundle, profile]);

  const activeLogs = useMemo(() => {
    if (!bundle) return [];
    return getActiveLogs(bundle.logs).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }, [bundle]);

  const photoLogs = useMemo(
    () => activeLogs.filter((l) => Boolean(l.photo_url || l.photo_path)),
    [activeLogs],
  );

  const standings = useMemo(() => (bundle ? computeStandings(bundle) : null), [bundle]);

  const derived = useMemo(() => {
    if (!bundle || !profile || !standings) return null;
    const { session, challenges } = bundle;
    const isHost = session.host_id === profile.id;
    const isWaiting = session.status === 'waiting';
    const isCompleted = session.status === 'completed';
    const isTimeRace = isTimeRaceSession(session);
    const hasTimeLimit = hasSessionTimeLimit(session);
    const canLogProgress = canLogProgressForSession(session);
    const elapsed = getSessionElapsedSeconds(session, nowMs);
    const remaining = getSessionRemainingSeconds(session, nowMs);
    const isTimeUp = session.status === 'active' && hasTimeLimit && remaining === 0;
    const timePct = hasTimeLimit
      ? Math.min(100, Math.round((elapsed / Math.max(1, session.duration_seconds)) * 100))
      : 0;
    const globalPace = computeSessionGlobalPace(session, standings.overallCompletionPct, nowMs);

    const myStandingIdx = standings.participants.findIndex((p) => p.userId === profile.id);
    const myRaceStanding = myStandingIdx >= 0 ? standings.participants[myStandingIdx] : null;
    const myRaceRank = myStandingIdx >= 0 ? myStandingIdx + 1 : null;
    const finishersCount = standings.participants.filter(
      (p) => typeof p.finishElapsedSeconds === 'number',
    ).length;

    const photoCountdown =
      session.status === 'active' || session.status === 'paused'
        ? (challenges
            .map((c) => getNextPhotoSlotCountdown(session, c, activeLogs, nowMs))
            .find((item) => item !== null && !item.allSlotsFilled) ?? null)
        : null;

    const missingPhotoReminder =
      session.status === 'active'
        ? (challenges
            .filter((c) => c.type === 'photo_periodic')
            .map((c) => {
              const slot = getCurrentPhotoSlot(session, c, nowMs);
              const hasSlot = activeLogs.some(
                (l) => l.challenge_id === c.id && l.slot_index === slot,
              );
              return hasSlot ? null : { challenge: c, slot };
            })
            .find(Boolean) ?? null)
        : null;

    return {
      isHost,
      isWaiting,
      isCompleted,
      isTimeRace,
      hasTimeLimit,
      canLogProgress,
      elapsed,
      remaining,
      isTimeUp,
      timePct,
      globalPace,
      myRaceStanding,
      myRaceRank,
      finishersCount,
      photoCountdown,
      missingPhotoReminder,
    };
  }, [bundle, profile, standings, activeLogs, nowMs]);

  const resetFilters = useCallback(() => {
    setFilterScope('all');
    setFilterCategory('all');
    setShowCompleted(false);
    setSearchQuery('');
  }, []);

  const focusChallengeByTitle = useCallback(
    (challengeTitle: string, challengeId?: string) => {
      setActiveTab('challenges');
      setFilterScope('all');
      setFilterCategory('all');
      const targetId =
        challengeId ?? bundle?.challenges.find((c) => c.title === challengeTitle)?.id;
      if (targetId && challengeCompletionMap.get(targetId)) {
        setShowCompleted(true);
      }
      setSearchQuery(challengeTitle);
    },
    [bundle, challengeCompletionMap, setActiveTab],
  );

  const challengeFilters = useMemo(() => {
    const challenges = bundle?.challenges ?? [];
    const isCompleted = bundle?.session.status === 'completed';
    const completedCount = challenges.filter((c) => challengeCompletionMap.get(c.id)).length;
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const hideCompletedByDefault = !isCompleted && !showCompleted;

    const categoryCounts: Record<'sport' | 'gaming' | 'fun' | 'other', number> = {
      sport: 0,
      gaming: 0,
      fun: 0,
      other: 0,
    };
    for (const ch of challenges) {
      categoryCounts[ch.category] += 1;
    }

    const visibleCategoryChips = (
      [
        { key: 'all' as const, label: 'Tout', count: challenges.length },
        { key: 'sport' as const, label: 'Sport', count: categoryCounts.sport },
        { key: 'gaming' as const, label: 'Gaming', count: categoryCounts.gaming },
        { key: 'fun' as const, label: 'Fun', count: categoryCounts.fun },
        { key: 'other' as const, label: 'Autre', count: categoryCounts.other },
      ] as const
    ).filter((cat) => cat.key === 'all' || cat.count > 0 || filterCategory === cat.key);

    const filteredChallenges = manageMode
      ? challenges
      : challenges.filter((c) => {
          if (filterScope !== 'all' && c.scope !== filterScope) return false;
          if (filterCategory !== 'all' && c.category !== filterCategory) return false;
          if (hideCompletedByDefault && challengeCompletionMap.get(c.id)) return false;
          if (normalizedQuery) {
            const hay = `${c.title} ${c.unit} ${c.category}`.toLowerCase();
            if (!hay.includes(normalizedQuery)) return false;
          }
          return true;
        });

    const { active: activeFilteredChallenges, completed: completedFilteredChallenges } = manageMode
      ? { active: filteredChallenges, completed: [] as Challenge[] }
      : sortChallengesByCompletion(filteredChallenges, challengeCompletionMap);

    const hasActiveFilters =
      filterScope !== 'all' ||
      filterCategory !== 'all' ||
      (!isCompleted && showCompleted) ||
      normalizedQuery.length > 0;

    const hiddenOnlyBecauseCompleted =
      !manageMode &&
      hideCompletedByDefault &&
      challenges.length > 0 &&
      filteredChallenges.length === 0 &&
      completedCount > 0 &&
      challenges.some((c) => {
        if (filterScope !== 'all' && c.scope !== filterScope) return false;
        if (filterCategory !== 'all' && c.category !== filterCategory) return false;
        if (normalizedQuery) {
          const hay = `${c.title} ${c.unit} ${c.category}`.toLowerCase();
          if (!hay.includes(normalizedQuery)) return false;
        }
        return Boolean(challengeCompletionMap.get(c.id));
      });

    return {
      completedCount,
      visibleCategoryChips,
      filteredChallenges,
      activeFilteredChallenges,
      completedFilteredChallenges,
      hasActiveFilters,
      hiddenOnlyBecauseCompleted,
    };
  }, [
    bundle,
    challengeCompletionMap,
    manageMode,
    filterScope,
    filterCategory,
    showCompleted,
    searchQuery,
  ]);

  return {
    filterScope,
    setFilterScope,
    filterCategory,
    setFilterCategory,
    showCompleted,
    setShowCompleted,
    filtersOpen,
    setFiltersOpen,
    searchQuery,
    setSearchQuery,
    resetFilters,
    focusChallengeByTitle,
    challengeCompletionMap,
    activeLogs,
    photoLogs,
    standings,
    derived,
    challengeFilters,
  };
}
