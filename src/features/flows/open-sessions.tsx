import { useQuery, type QueryClient } from '@tanstack/react-query';
import { editorApi } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { EditorSessionSummary } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useHasRole } from '@/features/auth';
import { useNow } from '@/lib/use-now';
import { openSessionsQuery } from './queries';

interface OpenSessions {
  /** Sessions with changes that are not in a draft yet, most recently changed first. */
  sessions: EditorSessionSummary[];
  isLoading: boolean;
  hasFailed: boolean;
  retry: () => void;
}

export function useOpenSessions(): OpenSessions {
  const canEdit = useHasRole('EDITOR');
  const now = useNow();
  const query = useQuery({ ...openSessionsQuery, enabled: canEdit });
  return {
    sessions: (query.data ?? []).filter(
      (it) => it.hasUnsavedChanges && Date.parse(it.expiresAt) > now,
    ),
    isLoading: canEdit && query.isPending,
    hasFailed: query.isLoadingError,
    retry: () => void query.refetch(),
  };
}

/** Without this, unsaved changes would seem to be gone. */
export function OpenSessionsError({ onRetry }: { onRetry: () => void }) {
  return (
    <Notice
      tone="warning"
      action={
        <Button size="sm" onClick={onRetry}>
          Try again
        </Button>
      }
    >
      Guardian could not check whether you have changes that are not in a draft yet.
    </Notice>
  );
}

/** Deletes the working copy on the server. */
export async function discardSession(sessionId: string): Promise<void> {
  try {
    await editorApi.discard(sessionId);
  } catch (error) {
    // Already gone is what the user wanted.
    if (!hasCode(error, 'NOT_FOUND')) {
      throw error;
    }
  }
}

/** Takes a discarded session off the screen at once, then asks the server again. */
export function removeOpenSession(queryClient: QueryClient, sessionId: string): Promise<void> {
  const { queryKey } = openSessionsQuery;
  queryClient.setQueryData(queryKey, (sessions) => sessions?.filter((it) => it.id !== sessionId));
  return queryClient.invalidateQueries({ queryKey });
}

/** Drops the list, so the next page that shows it waits for the current one. */
export function forgetOpenSessions(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: openSessionsQuery.queryKey });
}
