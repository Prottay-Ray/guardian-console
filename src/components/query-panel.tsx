import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { hasCode } from '@/api/errors';
import { Panel } from './ui/page';
import { EmptyState, ErrorState, LoadingRows } from './ui/states';

/** The server gives the same answer for what does not exist and for what the user may not see. */
export function MissingState({ what }: { what: string }) {
  return (
    <EmptyState title={`This ${what} does not exist, or you have no access to it`}>
      The link may be wrong, the {what} may be deleted, or someone removed your access. A manager
      can add you again.
    </EmptyState>
  );
}

interface QueryPanelProps<T> {
  query: UseQueryResult<T>;
  /** Names what is loaded, for when it cannot be found. */
  what?: string;
  children: (data: T) => ReactNode;
}

/** A panel that shows what was loaded, or why it is not there. */
export function QueryPanel<T>({ query, what, children }: QueryPanelProps<T>) {
  return (
    <Panel>
      {what && hasCode(query.error, 'NOT_FOUND') ? (
        <MissingState what={what} />
      ) : query.data !== undefined ? (
        children(query.data)
      ) : query.isPending ? (
        <LoadingRows />
      ) : (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      )}
    </Panel>
  );
}
