import { useInfiniteQuery } from '@tanstack/react-query';
import { Bot } from 'lucide-react';
import { useState } from 'react';
import { failureText } from '@/api/errors';
import type { AgentToken } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { plural } from '@/lib/format';
import { agentTokensQuery, type TokenScope } from './queries';
import { RevokeDialog } from './revoke-dialog';
import { hasEnded } from './token-status';
import { TokenTable } from './token-table';

interface TokenListProps {
  scope: TokenScope;
  /** The one that a link leads to. */
  linkedId: number | undefined;
}

/** The tokens that work, and behind a button those that never will again. */
export function TokenList({ scope, linkedId }: TokenListProps) {
  const list = useInfiniteQuery(agentTokensQuery(scope));
  const [showsEnded, setShowsEnded] = useState<boolean | null>(null);
  const [revoking, setRevoking] = useState<AgentToken | null>(null);
  if (list.isLoadingError) {
    return (
      <Panel>
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      </Panel>
    );
  }
  if (!list.data) {
    return (
      <Panel>
        <LoadingRows />
      </Panel>
    );
  }
  const tokens = list.data.pages.flatMap(({ items }) => items);
  const ended = tokens.filter(hasEnded);
  const working = tokens.filter((token) => !hasEnded(token));
  const isOpen = showsEnded ?? ended.some(({ id }) => id === linkedId);
  const table = { showsPerson: scope !== 'own', linkedId, onRevoke: setRevoking };
  return (
    <div className="flex flex-col gap-4">
      <Panel>
        {working.length === 0 ? (
          <EmptyState
            title={ended.length === 0 ? 'No agent tokens yet' : 'No token works at the moment'}
            icon={Bot}
          >
            {scope === 'own' &&
              'With a token, your coding agent can explain your flows and prepare new versions.'}
          </EmptyState>
        ) : (
          <TokenTable label="Agent tokens" tokens={working} {...table} />
        )}
      </Panel>
      {ended.length > 0 && (
        <Button
          variant="ghost"
          className="self-start"
          aria-expanded={isOpen}
          onClick={() => setShowsEnded(!isOpen)}
        >
          {isOpen ? 'Hide' : 'Show'} {plural(ended.length, 'token')} that no longer{' '}
          {ended.length === 1 ? 'works' : 'work'}
        </Button>
      )}
      {isOpen && ended.length > 0 && (
        <Panel>
          <TokenTable label="Tokens that no longer work" tokens={ended} {...table} />
        </Panel>
      )}
      {list.isFetchNextPageError && (
        <Notice tone="danger">Older tokens could not be loaded. {failureText(list.error)}</Notice>
      )}
      {list.hasNextPage && (
        <Button
          className="self-center"
          pending={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          Load older tokens
        </Button>
      )}
      {revoking && <RevokeDialog token={revoking} onClose={() => setRevoking(null)} />}
    </div>
  );
}
