import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { environmentsApi } from '@/api/endpoints';

const ENVIRONMENTS_KEY = ['environments'] as const;

/** Sorted by the server from Development to Production. */
export const environmentsQuery = queryOptions({
  queryKey: [...ENVIRONMENTS_KEY, 'list'],
  queryFn: async () => (await environmentsApi.list()).items,
});

/** The audiences that were used before in an environment. */
export const audiencesQuery = (environmentId: number) =>
  queryOptions({
    queryKey: [...ENVIRONMENTS_KEY, 'audiences', environmentId],
    queryFn: async () => (await environmentsApi.listAudiences(environmentId)).audienceIds,
  });

/** Call this after any change to an environment, or to the audiences in it. */
export function refreshEnvironments(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: ENVIRONMENTS_KEY });
}

export function useEnvironmentName(): (id: number) => string {
  const environments = useQuery(environmentsQuery).data;
  return useCallback(
    (id) => environments?.find((it) => it.id === id)?.name ?? (environments ? 'Unknown' : '…'),
    [environments],
  );
}
