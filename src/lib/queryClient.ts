import { QueryClient } from '@tanstack/react-query';
import { dataService } from '../services/dataService';
import {
  flushOfflineQueue,
  type FlushOfflineQueueResult,
  type OfflineQueueItem,
} from './offlineQueue';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const queryKeys = {
  sessionSummaries: (userId: string) => ['sessionSummaries', userId] as const,
  mySessions: (userId: string) => ['mySessions', userId] as const,
  sessionBundle: (sessionId: string) => ['sessionBundle', sessionId] as const,
  friendships: (userId: string) => ['friendships', userId] as const,
  exercises: () => ['exercises'] as const,
  templates: (userId: string) => ['templates', userId] as const,
};

async function executeOfflineAction(item: OfflineQueueItem): Promise<void> {
  switch (item.type) {
    case 'add_log': {
      await dataService.addProgressLog({
        sessionId: item.sessionId,
        challengeId: item.challengeId,
        userId: item.userId,
        deltaValue: item.deltaValue,
        slotIndex: item.slotIndex ?? null,
        note: item.note ?? null,
      });
      return;
    }
    case 'undo_log': {
      await dataService.undoProgressLog(item.logId);
      return;
    }
    case 'toggle_reaction': {
      await dataService.toggleLogReaction({
        sessionId: item.sessionId,
        logId: item.logId,
        userId: item.userId,
        emoji: item.emoji,
      });
      return;
    }
  }
}

export async function flushPendingOfflineActions(): Promise<FlushOfflineQueueResult> {
  const result = await flushOfflineQueue(executeOfflineAction);

  if (result.processed > 0 || result.dropped > 0) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sessionBundle'] }),
      queryClient.invalidateQueries({ queryKey: ['sessionSummaries'] }),
      queryClient.invalidateQueries({ queryKey: ['mySessions'] }),
    ]);
  }

  return result;
}
