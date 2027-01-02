import { useCallback, useRef, type RefObject } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { dataService } from '../../services/dataService';
import type {
  Profile,
  ProgressLog,
  ProgressLogReaction,
  ReactionEmoji,
  SessionBundle,
} from '../../types';
import {
  canLogProgressForSession,
  computeChallengeRatioForViewer,
  computeStandings,
  detectPersonalRecord,
  formatRaceTime,
  getSessionElapsedSeconds,
  isSessionFullyCompleted,
  isTimeRaceSession,
} from '../../lib/stats';
import { formatChallengeValue, formatMinutesSeconds } from '../../lib/format';
import { triggerVibration, type AlertPreferences } from '../../lib/alerts';
import {
  enqueueOfflineAction,
  isLikelyNetworkError,
  removeOfflineAction,
} from '../../lib/offlineQueue';
import type { CelebrationEvent } from '../../components/CelebrationOverlay';
import {
  getErrorMessage,
  isOptimisticLogId,
  OPTIMISTIC_LOG_PREFIX,
  type LogProgressParams,
} from './sessionControllerTypes';

export interface UseSessionProgressMutationsParams {
  sessionId: string | undefined;
  bundle: SessionBundle | null;
  profile: Profile | null;
  historicalBundles: SessionBundle[];
  queryClient: QueryClient;
  alertPrefsRef: RefObject<AlertPreferences>;
  showToast: (text: string, log?: ProgressLog) => void;
  dismissToast: () => void;
  invalidateSessionLists: () => void;
  refreshBundle: () => Promise<SessionBundle | null>;
  triggerCelebration: (kind: CelebrationEvent['kind'], title: string, subtitle?: string) => void;
}

export function useSessionProgressMutations({
  sessionId,
  bundle,
  profile,
  historicalBundles,
  queryClient,
  alertPrefsRef,
  showToast,
  dismissToast,
  invalidateSessionLists,
  refreshBundle,
  triggerCelebration,
}: UseSessionProgressMutationsParams) {
  const lastOptimisticTsRef = useRef(0);
  const optimisticToQueueIdRef = useRef<Map<string, string>>(new Map());
  const cancelledOptimisticIdsRef = useRef<Set<string>>(new Set());

  const handleLog = useCallback(
    async (params: LogProgressParams) => {
      if (!bundle || !profile || !sessionId) return;
      if (!canLogProgressForSession(bundle.session)) {
        showToast('Lance la session avant de remplir les défis !');
        return;
      }

      const currentBundle =
        queryClient.getQueryData<SessionBundle | null>(['sessionBundle', sessionId]) ?? bundle;
      const isTimeRace = isTimeRaceSession(currentBundle.session);
      const wasChallengeDone =
        computeChallengeRatioForViewer(currentBundle, params.challenge, profile.id) >= 1;
      const wasSessionDone = isSessionFullyCompleted(currentBundle);
      const wasMyRaceFinished = isTimeRace
        ? typeof computeStandings(currentBundle).participants.find((p) => p.userId === profile.id)
            ?.finishElapsedSeconds === 'number'
        : false;

      const label =
        params.challenge.type === 'boolean'
          ? `${params.challenge.title} validé !`
          : params.challenge.type === 'photo_periodic'
            ? `Photo H${params.slotIndex || 1} ajoutée !`
            : `+${formatChallengeValue(params.challenge.type, params.deltaValue, params.challenge.unit)} sur ${params.challenge.title}`;

      const hasBinaryPhoto = Boolean(params.compressedPhoto);
      let optimisticId: string | null = null;
      let optimisticLog: ProgressLog | null = null;

      if (!hasBinaryPhoto) {
        const nextTs = Math.max(Date.now(), lastOptimisticTsRef.current + 1);
        lastOptimisticTsRef.current = nextTs;
        optimisticId = `${OPTIMISTIC_LOG_PREFIX}${nextTs}`;
        optimisticLog = {
          id: optimisticId,
          session_id: currentBundle.session.id,
          challenge_id: params.challenge.id,
          user_id: profile.id,
          delta_value: params.deltaValue,
          slot_index: params.slotIndex ?? null,
          note: params.note?.trim() ? params.note.trim() : null,
          photo_path: null,
          photo_url: null,
          session_elapsed_seconds: getSessionElapsedSeconds(currentBundle.session, nextTs),
          created_at: new Date(nextTs).toISOString(),
          deleted_at: null,
        };

        let optimisticBundle: SessionBundle | null = null;
        queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
          if (!prev) return prev;
          optimisticBundle = { ...prev, logs: [...prev.logs, optimisticLog!] };
          return optimisticBundle;
        });

        triggerVibration(18, alertPrefsRef.current);

        const optimisticWillAutoComplete =
          Boolean(optimisticBundle) &&
          optimisticBundle!.session.status === 'active' &&
          isSessionFullyCompleted(optimisticBundle!);

        if (!optimisticWillAutoComplete) {
          showToast(label, optimisticLog);
        }
      }

      try {
        const created = await dataService.addProgressLog({
          sessionId: currentBundle.session.id,
          challengeId: params.challenge.id,
          userId: profile.id,
          deltaValue: params.deltaValue,
          slotIndex: params.slotIndex,
          note: params.note,
          compressedPhoto: params.compressedPhoto,
        });

        // Si l'utilisateur a déjà annulé le log optimiste pendant l'appel réseau
        if (optimisticId && cancelledOptimisticIdsRef.current.has(optimisticId)) {
          cancelledOptimisticIdsRef.current.delete(optimisticId);
          const deletedAt = new Date().toISOString();
          queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
            if (!prev) return prev;
            const cleaned = prev.logs.filter((l) => l.id !== optimisticId && l.id !== created.id);
            return {
              ...prev,
              logs: [...cleaned, { ...created, deleted_at: deletedAt }],
            };
          });
          try {
            await dataService.undoProgressLog(created.id);
          } catch (undoErr) {
            if (isLikelyNetworkError(undoErr)) {
              enqueueOfflineAction({
                type: 'undo_log',
                sessionId: currentBundle.session.id,
                logId: created.id,
              });
            }
          }
          invalidateSessionLists();
          return;
        }

        let updatedBundle: SessionBundle | null = null;
        queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
          if (!prev) return prev;
          const withoutOptimistic = optimisticId
            ? prev.logs.filter((l) => l.id !== optimisticId)
            : prev.logs;
          const alreadyExists = withoutOptimistic.some((l) => l.id === created.id);
          const nextLogs = alreadyExists
            ? withoutOptimistic.map((l) => (l.id === created.id ? created : l))
            : [...withoutOptimistic, created];
          updatedBundle = { ...prev, logs: nextLogs };
          return updatedBundle;
        });

        const refreshed = updatedBundle ?? (await refreshBundle());
        invalidateSessionLists();

        const willAutoComplete =
          Boolean(refreshed) &&
          refreshed!.session.status === 'active' &&
          !refreshed!.logs.some((l) => !l.deleted_at && isOptimisticLogId(l.id)) &&
          isSessionFullyCompleted(refreshed!);

        if (!willAutoComplete) {
          showToast(label, created);
        }

        if (refreshed) {
          const updatedChallenge =
            refreshed.challenges.find((c) => c.id === params.challenge.id) || params.challenge;
          const isChallengeNowDone =
            !wasChallengeDone &&
            computeChallengeRatioForViewer(refreshed, updatedChallenge, profile.id) >= 1;
          const isSessionNowDone = !wasSessionDone && isSessionFullyCompleted(refreshed);

          const refreshedStandings = isTimeRace ? computeStandings(refreshed) : null;
          const myRaceIdx = refreshedStandings
            ? refreshedStandings.participants.findIndex((p) => p.userId === profile.id)
            : -1;
          const myRaceEntry =
            refreshedStandings && myRaceIdx >= 0
              ? refreshedStandings.participants[myRaceIdx]
              : null;
          const isMyRaceNowFinished =
            isTimeRace &&
            !wasMyRaceFinished &&
            typeof myRaceEntry?.finishElapsedSeconds === 'number';

          const mergedBundles = [
            ...historicalBundles.filter((b) => b.session.id !== refreshed.session.id),
            refreshed,
          ];
          queryClient.setQueryData<SessionBundle[]>(['mySessions', profile.id], mergedBundles);

          const recordHit = detectPersonalRecord({
            userId: profile.id,
            challenge: updatedChallenge,
            deltaValue: params.deltaValue,
            bundles: mergedBundles,
            excludeLogId: created.id,
          });

          const recordLabel = recordHit
            ? recordHit.kind === 'timer'
              ? `${formatMinutesSeconds(recordHit.value)} (ancien : ${formatMinutesSeconds(recordHit.previousBest)})`
              : `+${recordHit.value} ${recordHit.unit} (ancien : +${recordHit.previousBest})`
            : undefined;

          if (willAutoComplete) {
            // La clôture automatique + VictoryCelebration prennent le relais sans doublon
          } else if (isMyRaceNowFinished && typeof myRaceEntry?.finishElapsedSeconds === 'number') {
            triggerCelebration(
              'session',
              'Ligne d’arrivée franchie !',
              `Chrono figé : ${formatRaceTime(myRaceEntry.finishElapsedSeconds)} · #${myRaceIdx + 1} provisoire`,
            );
          } else if (isSessionNowDone) {
            triggerCelebration(
              'session',
              'Session complétée à 100 % !',
              recordLabel
                ? `Tous les défis validés + record ${recordLabel}`
                : 'Bravo à toute l’équipe !',
            );
          } else if (recordHit && isChallengeNowDone) {
            triggerCelebration(
              'record',
              'Défi validé + Record perso !',
              `${updatedChallenge.title} · ${recordLabel}`,
            );
          } else if (recordHit) {
            triggerCelebration(
              'record',
              'Nouveau record personnel !',
              `${updatedChallenge.title} · ${recordLabel}`,
            );
          } else if (isChallengeNowDone) {
            triggerCelebration('challenge', 'Défi complété à 100 % !', updatedChallenge.title);
          }
        }
      } catch (err) {
        if (!hasBinaryPhoto && optimisticId && isLikelyNetworkError(err)) {
          const queuedItem = enqueueOfflineAction({
            type: 'add_log',
            sessionId: currentBundle.session.id,
            challengeId: params.challenge.id,
            userId: profile.id,
            deltaValue: params.deltaValue,
            slotIndex: params.slotIndex ?? null,
            note: params.note ?? null,
          });
          optimisticToQueueIdRef.current.set(optimisticId, queuedItem.id);
          showToast('Enregistré hors ligne — synchronisation auto au retour du réseau');
          return;
        }

        // Rollback propre du cache en cas d'erreur métier non-réseau
        if (optimisticId) {
          cancelledOptimisticIdsRef.current.delete(optimisticId);
          queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              logs: prev.logs.filter((l) => l.id !== optimisticId),
            };
          });
        }

        showToast(getErrorMessage(err, 'Impossible d’enregistrer cette progression.'));
        if (hasBinaryPhoto) {
          throw err;
        }
      }
    },
    [
      bundle,
      profile,
      sessionId,
      queryClient,
      alertPrefsRef,
      showToast,
      invalidateSessionLists,
      refreshBundle,
      historicalBundles,
      triggerCelebration,
    ],
  );

  const handleUndo = useCallback(
    async (log: ProgressLog) => {
      if (!sessionId) return;
      dismissToast();

      const deletedAt = new Date().toISOString();
      queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          logs: prev.logs.map((entry) =>
            entry.id === log.id ? { ...entry, deleted_at: deletedAt } : entry,
          ),
        };
      });

      if (isOptimisticLogId(log.id)) {
        const queuedId = optimisticToQueueIdRef.current.get(log.id);
        if (queuedId) {
          optimisticToQueueIdRef.current.delete(log.id);
          removeOfflineAction(queuedId);
        } else {
          cancelledOptimisticIdsRef.current.add(log.id);
        }
        return;
      }

      try {
        await dataService.undoProgressLog(log.id);
        invalidateSessionLists();
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          enqueueOfflineAction({
            type: 'undo_log',
            sessionId,
            logId: log.id,
          });
          showToast('Annulation enregistrée hors ligne — synchronisation auto au retour du réseau');
          return;
        }

        // Rollback en cas d'erreur métier
        queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            logs: prev.logs.map((entry) =>
              entry.id === log.id ? { ...entry, deleted_at: log.deleted_at } : entry,
            ),
          };
        });
        showToast(getErrorMessage(err, 'Impossible d’annuler cette entrée.'));
      }
    },
    [sessionId, dismissToast, queryClient, invalidateSessionLists, showToast],
  );

  const handleToggleReaction = useCallback(
    async (logId: string, emoji: ReactionEmoji) => {
      if (!bundle || !profile || !sessionId) return;

      const currentBundle =
        queryClient.getQueryData<SessionBundle | null>(['sessionBundle', sessionId]) ?? bundle;
      const existingReaction =
        (currentBundle.reactions ?? []).find(
          (r) => r.log_id === logId && r.user_id === profile.id && r.emoji === emoji,
        ) ?? null;

      const optimisticReaction: ProgressLogReaction | null = existingReaction
        ? null
        : {
            id: `optimistic-reaction-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            session_id: sessionId,
            log_id: logId,
            user_id: profile.id,
            emoji,
            created_at: new Date().toISOString(),
          };

      queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
        if (!prev) return prev;
        const currentReactions = prev.reactions ?? [];
        const nextReactions = existingReaction
          ? currentReactions.filter((r) => r.id !== existingReaction.id)
          : [...currentReactions, optimisticReaction!];
        return { ...prev, reactions: nextReactions };
      });

      if (isOptimisticLogId(logId)) {
        return;
      }

      try {
        await dataService.toggleLogReaction({
          sessionId,
          logId,
          userId: profile.id,
          emoji,
        });
        void queryClient.invalidateQueries({ queryKey: ['sessionBundle', sessionId] });
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          enqueueOfflineAction({
            type: 'toggle_reaction',
            sessionId,
            logId,
            userId: profile.id,
            emoji,
          });
          showToast('Réaction enregistrée hors ligne — synchronisation auto au retour du réseau');
          return;
        }

        // Rollback en cas d'erreur métier
        queryClient.setQueryData<SessionBundle | null>(['sessionBundle', sessionId], (prev) => {
          if (!prev) return prev;
          const currentReactions = prev.reactions ?? [];
          const nextReactions = existingReaction
            ? currentReactions.some((r) => r.id === existingReaction.id)
              ? currentReactions
              : [...currentReactions, existingReaction]
            : currentReactions.filter((r) => r.id !== optimisticReaction?.id);
          return { ...prev, reactions: nextReactions };
        });
        showToast(getErrorMessage(err, 'Impossible de mettre à jour la réaction.'));
      }
    },
    [bundle, profile, sessionId, queryClient, showToast],
  );

  return {
    handleLog,
    handleUndo,
    handleToggleReaction,
  };
}
