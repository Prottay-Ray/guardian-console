import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { loadAll, servicesApi } from '@/api/endpoints';

export const SERVICES_KEY = ['services'] as const;

export const servicesQuery = queryOptions({
  queryKey: [...SERVICES_KEY, 'list'],
  queryFn: () => loadAll(servicesApi.list),
});

/** The services that the flows of a project may use. */
export const projectServicesQuery = (projectId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'of-project', projectId],
    queryFn: () => loadAll((page) => servicesApi.list({ ...page, projectId })),
  });

export const serviceQuery = (serviceId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'detail', serviceId],
    queryFn: () => servicesApi.get(serviceId),
  });

/** Every project and flow that uses it, also those that the user cannot open. */
export const usageQuery = (serviceId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'usage', serviceId],
    queryFn: async () => (await servicesApi.getUsage(serviceId)).projects,
    // Publishing a flow of any project changes it.
    staleTime: 0,
  });

export const credentialsQuery = (serviceId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'credentials', serviceId],
    queryFn: () => loadAll((page) => servicesApi.listCredentials(serviceId, page)),
  });

export const allowedNetworksQuery = (serviceId: number, environmentId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'allowed-networks', serviceId, environmentId],
    queryFn: () => servicesApi.listNetworks(serviceId, environmentId),
  });

export const connectionsQuery = (serviceId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'connections', serviceId],
    queryFn: () => servicesApi.getConnections(serviceId),
  });

/** Most recently seen first. */
export const instancesQuery = (serviceId: number, environmentId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'instances', serviceId, environmentId],
    queryFn: async () => (await servicesApi.listInstances(serviceId, environmentId)).items,
    // They come and go by themselves, so what was loaded before says little.
    staleTime: 0,
  });

/** Call this after any change to a service, or to the services of a project. */
export function refreshServices(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
}

export function useServiceNames(): ReadonlyMap<number, string> {
  const services = useQuery(servicesQuery).data;
  return useMemo(() => new Map(services?.map((service) => [service.id, service.name])), [services]);
}
