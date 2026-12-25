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

/** Call this after any change to a service, or to the services of a project. */
export function refreshServices(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: SERVICES_KEY });
}

export function useServiceNames(): ReadonlyMap<number, string> {
  const services = useQuery(servicesQuery).data;
  return useMemo(() => new Map(services?.map((service) => [service.id, service.name])), [services]);
}
