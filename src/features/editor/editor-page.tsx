import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { hasCode } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { forgetOpenSessions } from '@/features/flows';
import { useEffect } from 'react';
import { EditorScreen } from './editor-screen';
import { loadEditorSource } from './store/editor-source';

export function EditorPage() {
  const { sessionId } = useParams({ from: '/signed-in/editor/$sessionId' });
  const queryClient = useQueryClient();
  // Autosave, saving and finalizing change the list of open sessions, and nothing here shows it.
  useEffect(() => forgetOpenSessions(queryClient), [queryClient]);
  const source = useQuery({
    queryKey: ['editor-source', sessionId],
    queryFn: () => loadEditorSource(sessionId),
    // The editor owns the copy it was opened with. Loading it again would show old data.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (source.isPending) {
    return (
      <main className="mx-auto max-w-md pt-20">
        <title>Editor · Guardian</title>
        <LoadingRows />
      </main>
    );
  }
  if (source.isLoadingError) {
    return (
      <main className="pt-10">
        <title>Editor · Guardian</title>
        {hasCode(source.error, 'NOT_FOUND') ? (
          <SessionEnded />
        ) : hasCode(source.error, 'ACCESS_DENIED') ? (
          <EmptyState isPage title="You can only view this flow now" action={<GoToFlows />}>
            Someone changed your access. Ask a manager of the flow for the access level Editor to go
            on with these changes.
          </EmptyState>
        ) : (
          <ErrorState error={source.error} onRetry={() => void source.refetch()} />
        )}
      </main>
    );
  }
  return <EditorScreen key={sessionId} source={source.data} />;
}

function SessionEnded() {
  return (
    <EmptyState isPage title="This editing session has ended" action={<GoToFlows />}>
      It expired, was finalized, or you no longer have access to the flow. Everything saved as a
      draft is still there. Open the flow to continue from it.
    </EmptyState>
  );
}

function GoToFlows() {
  return (
    <Button variant="primary" asChild>
      <Link to="/flows">Go to flows</Link>
    </Button>
  );
}
