import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Plus, SearchX, Server, Workflow } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { failureText } from '@/api/errors';
import type { Flow } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { useHasRole } from '@/features/auth';
import { servicesQuery } from '@/features/services';
import { cn } from '@/lib/cn';
import { useSettled } from '@/lib/use-settled';
import { FlowFilters } from './flow-filters';
import { FlowTable } from './flow-table';
import {
  hasFilters,
  NO_FILTERS,
  orderOf,
  sortBy,
  toRequest,
  type FlowsSearch,
} from './flows-search';
import { NewFlowDialog } from './new-flow-dialog';
import { flowsQuery } from './queries';
import { UnsavedFlows } from './unsaved-flows';

export function FlowsPage() {
  const canEdit = useHasRole('EDITOR');
  const [isCreating, setCreating] = useState(false);
  const { search, change, flows, list } = useFlowList();
  const isFiltered = hasFilters(search);
  // Rows of the previous filters say nothing about these ones.
  const isEmpty = flows?.length === 0 && !list.isPlaceholderData;
  const hasNoFlows = isEmpty && !isFiltered;
  const newButton = canEdit && (
    <Button variant="primary" onClick={() => setCreating(true)}>
      <Plus aria-hidden /> New flow
    </Button>
  );
  return (
    <Page
      title="Flows"
      description="The request sequences that Guardian checks."
      actions={!hasNoFlows && newButton}
    >
      {canEdit && <UnsavedFlows />}
      {!hasNoFlows && <FlowFilters search={search} onChange={change} />}
      <Panel>
        {list.isLoadingError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : hasNoFlows ? (
          <NoFlows newButton={newButton} />
        ) : isEmpty ? (
          <EmptyState
            title="No flow matches"
            icon={SearchX}
            action={<Button onClick={() => change(NO_FILTERS)}>Clear filters</Button>}
          />
        ) : !flows?.length ? (
          <LoadingRows />
        ) : (
          <div
            className={cn('transition-opacity', list.isPlaceholderData && 'opacity-60')}
            aria-busy={list.isPlaceholderData}
          >
            <FlowTable
              flows={flows}
              order={orderOf(search)}
              onSort={(column) => change(sortBy(column, orderOf(search)))}
            />
          </div>
        )}
      </Panel>
      {list.isFetchNextPageError && (
        <Notice tone="danger">More flows could not be loaded. {failureText(list.error)}</Notice>
      )}
      {list.hasNextPage && !list.isPlaceholderData && (
        <Button
          className="self-center"
          pending={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          Load more
        </Button>
      )}
      {isCreating && <NewFlowDialog onClose={() => setCreating(false)} />}
    </Page>
  );
}

/** The flows that the address asks for, and a way to change what it asks for. */
function useFlowList() {
  const search = useSearch({ from: '/signed-in/layout/flows' });
  const navigate = useNavigate({ from: '/flows' });
  const name = useSettled((search.q ?? '').trim());
  const list = useInfiniteQuery(flowsQuery(toRequest(search, name)));
  const change = (changes: FlowsSearch) =>
    void navigate({
      // The latest address, because typing can be faster than the page follows it.
      search: (current) => ({ ...current, ...changes }),
      replace: true,
    });
  return { search, change, list, flows: list.data && withoutRepeats(list.data.pages) };
}

/** A flow that changed since the first page was loaded can be on a later one again. */
function withoutRepeats(pages: { items: Flow[] }[]): Flow[] {
  return [...new Map(pages.flatMap(({ items }) => items).map((flow) => [flow.id, flow])).values()];
}

function NoFlows({ newButton }: { newButton: ReactNode }) {
  const isAdmin = useHasRole('ADMIN');
  const services = useQuery(servicesQuery);
  if (services.data?.length === 0) {
    return (
      <EmptyState
        title="Add a service first"
        icon={Server}
        action={
          isAdmin && (
            <Button variant="primary" asChild>
              <Link to="/services">Go to services</Link>
            </Button>
          )
        }
      >
        {isAdmin
          ? 'Every stage of a flow belongs to a service, so Guardian needs at least one.'
          : 'Every stage of a flow belongs to a service. Ask an administrator to add one.'}
      </EmptyState>
    );
  }
  return (
    <EmptyState title="No flows yet" icon={Workflow} action={newButton}>
      Describe a sequence such as booking, payment and confirmation, and Guardian checks that
      requests follow it.
    </EmptyState>
  );
}
