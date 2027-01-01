import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';
import { editorApi, flowsApi, loadAll } from '@/api/endpoints';
import type { Flow, FlowListRequest, FlowRollout, PublicationPlan } from '@/api/types';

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

/** Those that run with a service, as far as the reader can open them. */
export const flowsOfServiceQuery = (serviceId: number) =>
  queryOptions({
    queryKey: [...FLOWS_KEY, 'of-service', serviceId],
    queryFn: () => loadAll((page) => flowsApi.list({ ...page, serviceId, published: true })),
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

/**
 * How far the settings of an environment have arrived, and what does not work there. A version starts by
 * itself, so this also brings the flow up to date, and nobody has to ask for it as well.
 */
export const rolloutQuery = (flowId: number, environmentId: number) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'rollout', environmentId],
    queryFn: async ({ client }) => {
      const rollout = await flowsApi.getRollout(flowId, environmentId);
      const { queryKey } = flowQuery(flowId);
      const known = client.getQueryState(queryKey);
      if (known?.data) {
        if (isNewerThan(known.data, rollout)) {
          // Someone else published. What they did is only in the flow.
          void client.invalidateQueries({ queryKey, exact: true });
        } else {
          client.setQueryData(queryKey, withStarts(known.data, rollout), {
            updatedAt: known.dataUpdatedAt,
          });
        }
      }
      return rollout;
    },
    staleTime: 0,
  });

const startsOf = (flow: Flow, { settings }: FlowRollout) =>
  flow.settings.flatMap((setting) => {
    const start = settings.find((it) => it.settingId === setting.id)?.start;
    return start ? [{ setting, start }] : [];
  });

/** Whether the rollout is about a later publication than the flow. */
function isNewerThan(flow: Flow, rollout: FlowRollout): boolean {
  return startsOf(flow, rollout).some(
    ({ setting, start }) => Date.parse(start.waitingSince) > Date.parse(setting.start.waitingSince),
  );
}

/** An answer that is older than the flow, or in which nothing has started, changes nothing. */
function withStarts(flow: Flow, rollout: FlowRollout): Flow {
  const changed = startsOf(flow, rollout).filter(
    ({ setting, start }) =>
      start.waitingSince === setting.start.waitingSince &&
      setting.start.startedAt === null &&
      (start.startedAt !== null || start.late !== setting.start.late),
  );
  return changed.length === 0
    ? flow
    : {
        ...flow,
        settings: flow.settings.map((setting) => {
          const start = changed.find((it) => it.setting === setting)?.start;
          return start ? { ...setting, start } : setting;
        }),
      };
}

/** What the instances that would get a version could not do with it. */
export const publicationCheckQuery = (
  flowId: number,
  environmentId: number,
  plan: PublicationPlan,
) =>
  queryOptions({
    queryKey: [...flowKey(flowId), 'publication-check', environmentId, plan],
    queryFn: () => flowsApi.checkPublication(flowId, environmentId, plan),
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
