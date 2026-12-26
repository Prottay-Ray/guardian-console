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

/** Also the archived ones, for someone who picks one flow by its name. */
export const allFlowsQuery = queryOptions({
  queryKey: [...FLOWS_KEY, 'all'],
  queryFn: () => loadAll((page) => flowsApi.list(page)),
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

export const versionQuery = (flowId: number, versionId: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'version', versionId],
    queryFn: () => flowsApi.getVersion(flowId, versionId),
  });

/** Newest first, of all environments or of one. */
export const publicationsQuery = (flowId: number, environmentId?: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'publications', environmentId ?? 'all'],
    queryFn: () =>
      loadAll((page) =>
        flowsApi.listPublications(flowId, {
          ...page,
          ...(environmentId !== undefined && { environmentId }),
        }),
      ),
  });

/** How far the settings of an environment have arrived, and what does not work there. */
export const rolloutQuery = (flowId: number, environmentId: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'rollout', environmentId],
    queryFn: () => flowsApi.getRollout(flowId, environmentId),
    staleTime: 0,
  });

/** What the instances that would get a version could not do with it. */
export const publicationCheckQuery = (
  flowId: number,
  environmentId: number,
  version: { versionId: number; audienceIds: readonly string[] },
) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'publication-check', environmentId, version],
    queryFn: () => flowsApi.checkPublication(flowId, environmentId, version),
    // Somebody may have corrected a service a moment ago.
    staleTime: 0,
  });

/** The user's own editing sessions of flows they may edit, most recently changed first. */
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
