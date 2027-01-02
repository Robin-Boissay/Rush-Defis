import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Challenge } from '../../types';
import { hasAnyRunningStopwatch } from '../../lib/stopwatch';
import { useWakeLock } from '../../lib/wakeLock';
import {
  subscribeSessionPresence,
  type SessionPresenceHandle,
  type SessionPresenceMember,
} from '../../lib/presence';
import { findActiveStopwatchPresence, serializeStopwatchPresence } from './sessionControllerTypes';

export interface UseSessionPresenceParams {
  sessionId: string | undefined;
  profileId: string | undefined;
  profileName: string | undefined;
  profileAvatarUrl: string | null;
  challenges: Challenge[] | undefined;
  hasBundle: boolean;
  mountedRef: RefObject<boolean>;
}

export function useSessionPresence({
  sessionId,
  profileId,
  profileName,
  profileAvatarUrl,
  challenges,
  hasBundle,
  mountedRef,
}: UseSessionPresenceParams) {
  const [anyStopwatchRunning, setAnyStopwatchRunning] = useState(() =>
    sessionId ? hasAnyRunningStopwatch(sessionId) : false,
  );
  const [presenceMembers, setPresenceMembers] = useState<SessionPresenceMember[]>([]);

  const presenceHandleRef = useRef<SessionPresenceHandle | null>(null);
  const lastSentStopwatchSigRef = useRef<string>('');
  const challengesRef = useRef<Challenge[]>([]);

  // Maintenir l'écran allumé tant qu'un chrono tourne dans cette session
  useWakeLock(anyStopwatchRunning);

  useEffect(() => {
    challengesRef.current = challenges ?? [];
  }, [challenges]);

  // Surveillance locale des chronos actifs (Wake Lock)
  useEffect(() => {
    if (!sessionId) return;
    const syncStopwatchStatus = () => {
      setAnyStopwatchRunning(hasAnyRunningStopwatch(sessionId));
    };
    syncStopwatchStatus();
    window.addEventListener('rush-defis-stopwatch-update', syncStopwatchStatus);
    return () => window.removeEventListener('rush-defis-stopwatch-update', syncStopwatchStatus);
  }, [sessionId]);

  const pushActiveStopwatchToPresence = useCallback(() => {
    if (!sessionId || !presenceHandleRef.current) return;
    const activeSw = findActiveStopwatchPresence(sessionId, challengesRef.current);
    const sig = serializeStopwatchPresence(activeSw);
    if (sig === lastSentStopwatchSigRef.current) return;
    lastSentStopwatchSigRef.current = sig;
    presenceHandleRef.current.updateStopwatch(activeSw);
  }, [sessionId]);

  // Présence en direct + diffusion des chronos actifs
  useEffect(() => {
    if (!sessionId || !profileId || !profileName || !hasBundle) {
      setPresenceMembers([]);
      return;
    }

    const initialStopwatch = findActiveStopwatchPresence(sessionId, challengesRef.current);
    lastSentStopwatchSigRef.current = serializeStopwatchPresence(initialStopwatch);

    const handle = subscribeSessionPresence({
      sessionId,
      self: {
        userId: profileId,
        displayName: profileName,
        avatarUrl: profileAvatarUrl,
        activeStopwatch: initialStopwatch,
      },
      onSync: (members) => {
        if (mountedRef.current) {
          setPresenceMembers(members);
        }
      },
    });
    presenceHandleRef.current = handle;

    window.addEventListener('rush-defis-stopwatch-update', pushActiveStopwatchToPresence);
    return () => {
      window.removeEventListener('rush-defis-stopwatch-update', pushActiveStopwatchToPresence);
      handle.unsubscribe();
      if (presenceHandleRef.current === handle) {
        presenceHandleRef.current = null;
      }
      lastSentStopwatchSigRef.current = '';
      setPresenceMembers([]);
    };
  }, [
    sessionId,
    profileId,
    profileName,
    profileAvatarUrl,
    hasBundle,
    mountedRef,
    pushActiveStopwatchToPresence,
  ]);

  // Mettre à jour le titre/statut du chrono diffusé si la liste des défis évolue
  useEffect(() => {
    if (!hasBundle) return;
    pushActiveStopwatchToPresence();
  }, [challenges, hasBundle, pushActiveStopwatchToPresence]);

  return { presenceMembers };
}
