import { useQuery } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { agentConnectionsApi } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { AuthLayout } from '@/features/auth';
import { useNow } from '@/lib/use-now';
import { ConnectionRequest } from './connection-request';
import { REFUSALS } from './connection-search';
import { useReach } from './use-reach';

/** Where Guardian sends the browser when a program wants to sign in as the agent of a person. */
export function ConnectAgentPage() {
  const { request, error } = useSearch({ from: '/connect-agent' });
  if (request === undefined) {
    const { title, text } = REFUSALS[error ?? 'REQUEST_INVALID'];
    return <NothingToDecide title={title}>{text}</NothingToDecide>;
  }
  return <Decision key={request} requestId={request} />;
}

function Decision({ requestId }: { requestId: string }) {
  const now = useNow(5000);
  const connection = useQuery({
    queryKey: ['agent-connection', requestId],
    queryFn: () => agentConnectionsApi.get(requestId),
    gcTime: 0,
  });
  const { choice, failed: failedChoice, reload } = useReach();
  const isOver =
    hasCode(connection.error, 'NOT_FOUND') ||
    (connection.data !== undefined && Date.parse(connection.data.expiresAt) <= now);
  if (isOver) {
    return (
      <NothingToDecide title="This request has ended">
        It was answered already, or it is older than ten minutes. If your agent is not connected
        yet, start again in the program.
      </NothingToDecide>
    );
  }
  const failed = connection.isLoadingError ? connection : failedChoice;
  return (
    <AuthLayout title="Connect a program to Guardian?" wide>
      {failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : connection.data && choice ? (
        <ConnectionRequest
          requestId={requestId}
          connection={connection.data}
          choice={choice}
          onRefused={() => {
            void connection.refetch();
            void reload();
          }}
        />
      ) : (
        <LoadingRows />
      )}
    </AuthLayout>
  );
}

function NothingToDecide({ title, children }: { title: string; children: ReactNode }) {
  return (
    <AuthLayout title={title}>
      <p className="break-words">{children}</p>
      <Button className="mt-6" asChild>
        <Link to="/agent-tokens">Go to agent tokens</Link>
      </Button>
    </AuthLayout>
  );
}
