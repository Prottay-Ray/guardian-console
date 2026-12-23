import { queryOptions, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { loadAll, servicesApi } from '@/api/endpoints';

export const SERVICES_KEY = ['services'] as const;

export const servicesQuery = queryOptions({
  queryKey: [...SERVICES_KEY, 'list'],
  queryFn: () => loadAll(servicesApi.list),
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

export function useServiceNames(): ReadonlyMap<number, string> {
  const services = useQuery(servicesQuery).data;
  return useMemo(() => new Map(services?.map((service) => [service.id, service.name])), [services]);
}
