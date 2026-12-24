import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';
import { editorApi, flowsApi, loadAll } from '@/api/endpoints';
import type { FlowListRequest } from '@/api/types';

const FLOWS_KEY = ['flows'] as const;
/** Everything about one flow is cached below this key, so a change can refresh all of it. */
export const flowKey = (flowId: number) => [...FLOWS_KEY, 'one', flowId] as const;

/** Each combination of filters and order is a list of its own, so it starts at the first page. */
export const flowsQuery = (request: FlowListRequest) =>
  infiniteQueryOptions({
    queryKey: [...FLOWS_KEY, 'list', request],
    queryFn: ({ pageParam }) => flowsApi.list({ ...request, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    placeholderData: keepPreviousData,
  });

export const flowQuery = (flowId: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'flow'],
    queryFn: () => flowsApi.get(flowId),
  });

/** Newest first. */
export const versionsQuery = (flowId: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'versions'],
    queryFn: () => loadAll((page) => flowsApi.listVersions(flowId, page)),
  });

/** Newest first. */
export const publicationsQuery = (flowId: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'publications'],
    queryFn: () => loadAll((page) => flowsApi.listPublications(flowId, page)),
  });

/** The user's own editing sessions, most recently changed first. Viewers may not ask for them. */
export const openSessionsQuery = queryOptions({
  // Below the flows, because a new or deleted version decides whether a session is stale.
  queryKey: [...FLOWS_KEY, 'open-sessions'],
  queryFn: async () => (await editorApi.list()).items,
  // Autosave changes them, also in other tabs.
  staleTime: 0,
});

/** Call this after any change to a flow or its versions. */
export function refreshFlows(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: FLOWS_KEY });
}

/** Removes a deleted flow, so an open page does not ask the server for it again. */
export function forgetFlow(queryClient: QueryClient, flowId: number): void {
  queryClient.removeQueries({ queryKey: flowKey(flowId) });
}
