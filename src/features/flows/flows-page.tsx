import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { SearchX } from 'lucide-react';
import { useState } from 'react';
import { hasAccess } from '@/api/access';
import { Button } from '@/components/ui/button';
import { Page } from '@/components/ui/page';
import { EmptyState } from '@/components/ui/states';
import { projectsQuery } from '@/features/projects';
import { useSettled } from '@/lib/use-settled';
import { FlowFilters } from './flow-filters';
import { FlowResults, hasNothing } from './flow-results';
import {
  hasFilters,
  NO_FILTERS,
  orderOf,
  SHARED,
  sortBy,
  toRequest,
  type FlowsSearch,
} from './flows-search';
import { NewFlowButtons, NewFlowDialogs, type NewFlowWay } from './new-flow-ways';
import { NoFlows } from './no-flows';
import { flowsQuery } from './queries';
import { UnsavedFlows, useUnsavedFlows } from './unsaved-flows';

export function FlowsPage() {
  const canCreate = useQuery(projectsQuery).data?.some((it) => hasAccess(it, 'EDITOR')) ?? false;
  const [way, setWay] = useState<NewFlowWay | null>(null);
  const { search, name, change, list } = useFlowList();
  const hasNoFlows = hasNothing(list) && !hasFilters(search);
  const hasUnsaved = useUnsavedFlows(name).unsaved.length > 0;
  const newButtons = canCreate && <NewFlowButtons onChoose={setWay} />;
  return (
    <Page
      title="Flows"
      description="The request sequences that Guardian checks."
      actions={!hasNoFlows && newButtons}
    >
      {!hasNoFlows && <FlowFilters search={search} onChange={change} />}
      <UnsavedFlows name={name} />
      <FlowResults
        list={list}
        order={orderOf(search)}
        onSort={(column) => change(sortBy(column, orderOf(search)))}
        empty={
          hasNoFlows ? (
            <NoFlows newButtons={newButtons} />
          ) : (
            <EmptyState
              title={hasUnsaved ? 'No saved flow matches' : 'No flow matches'}
              icon={SearchX}
              action={<Button onClick={() => change(NO_FILTERS)}>Clear filters</Button>}
            />
          )
        }
      />
      <NewFlowDialogs
        way={way}
        projectId={search.project === SHARED ? undefined : search.project}
        onClose={() => setWay(null)}
      />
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
  return { search, name, change, list };
}
