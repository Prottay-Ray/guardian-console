import { useQuery, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { failureText } from '@/api/errors';
import type { FlowListItem, Page } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Panel } from '@/components/ui/page';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { environmentsQuery } from '@/features/environments';
import { cn } from '@/lib/cn';
import { FlowTable } from './flow-table';
import type { FlowOrder, SortableColumn } from './flows-search';

export type FlowList = UseInfiniteQueryResult<InfiniteData<Page<FlowListItem>, string | null>>;

interface FlowResultsProps {
  list: FlowList;
  order: FlowOrder;
  onSort: (column: SortableColumn) => void;
  hidesProject?: boolean;
  /** Shown when the server has no flow for the request. */
  empty: ReactNode;
}

/** The pages of flows that were loaded so far. */
export function FlowResults({ list, empty, ...table }: FlowResultsProps) {
  const environments = useQuery(environmentsQuery);
  const flows = list.data && withoutRepeats(list.data.pages);
  return (
    <>
      <Panel>
        {list.isLoadingError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : hasNothing(list) ? (
          <div role="status">{empty}</div>
        ) : !flows?.length || environments.isPending ? (
          // The rows would grow when the names of the environments arrive.
          <LoadingRows />
        ) : (
          <div
            className={cn('transition-opacity', list.isPlaceholderData && 'opacity-60')}
            aria-busy={list.isPlaceholderData}
          >
            <FlowTable flows={flows} environments={environments.data} {...table} />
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
    </>
  );
}

/** Rows of the previous request say nothing about this one. */
export function hasNothing(list: FlowList): boolean {
  return list.data?.pages[0]?.items.length === 0 && !list.isPlaceholderData;
}

/** A flow that changed since the first page was loaded can be on a later one again. */
function withoutRepeats(pages: Page<FlowListItem>[]): FlowListItem[] {
  return [...new Map(pages.flatMap(({ items }) => items).map((flow) => [flow.id, flow])).values()];
}
