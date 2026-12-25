import { useInfiniteQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ScrollText, SearchX } from 'lucide-react';
import { failureText } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { cn } from '@/lib/cn';
import { AgentFilter } from './agent-filter';
import { AuditFilters } from './audit-filters';
import { hasFilters, NO_FILTERS, type AuditSearch } from './audit-search';
import { AuditTable } from './audit-table';
import { ObjectFilter } from './object-filter';
import { auditQuery } from './queries';

const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

export function AuditPage() {
  const search = useSearch({ from: '/signed-in/layout/audit' });
  const navigate = useNavigate({ from: '/audit' });
  const change = (changes: AuditSearch) =>
    void navigate({ search: (current) => ({ ...current, ...changes }), replace: true });
  const list = useInfiniteQuery(auditQuery(search));
  const events = list.data?.pages.flatMap((page) => page.items);
  return (
    <Page
      title="Audit log"
      description="Who did what in Guardian, from the latest on. Nobody can change or delete an entry."
    >
      <AuditFilters search={search} onChange={change} />
      <AgentFilter
        agent={search.agent}
        events={events}
        onClear={() => change({ agent: undefined })}
      />
      <ObjectFilter search={search} onClear={() => change(NO_OBJECT)} />
      <Panel>
        {list.isLoadingError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : !events ? (
          <LoadingRows />
        ) : events.length === 0 ? (
          <div role="status">
            <NoEntries isFiltered={hasFilters(search)} onClear={() => change(NO_FILTERS)} />
          </div>
        ) : (
          <div
            className={cn('transition-opacity', list.isPlaceholderData && 'opacity-60')}
            aria-busy={list.isPlaceholderData}
          >
            <AuditTable events={events} />
          </div>
        )}
      </Panel>
      {list.isFetchNextPageError && (
        <Notice tone="danger">Older entries could not be loaded. {failureText(list.error)}</Notice>
      )}
      {list.hasNextPage && !list.isPlaceholderData && (
        <Button
          className="self-center"
          pending={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          Show older entries
        </Button>
      )}
      <p className="text-xs text-muted">
        Times are in your time zone, {TIME_ZONE}. People and things appear with the name that they
        have today, or had last. Guardian removes old entries after the time that is set on the
        server.
      </p>
    </Page>
  );
}

const NO_OBJECT = { flow: undefined, service: undefined, project: undefined };

function NoEntries({ isFiltered, onClear }: { isFiltered: boolean; onClear: () => void }) {
  return isFiltered ? (
    <EmptyState
      title="No entry matches"
      icon={SearchX}
      action={<Button onClick={onClear}>Clear filters</Button>}
    >
      It can also be so old that Guardian removed it.
    </EmptyState>
  ) : (
    <EmptyState title="Nothing happened yet" icon={ScrollText} />
  );
}
