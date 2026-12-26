import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectsApi } from '@/api/endpoints';
import { refreshServices, SERVICES_KEY } from './queries';

/** The services that the flows of a project may use, with who assigned them. */
export const assignedServicesQuery = (projectId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'assigned', projectId],
    queryFn: async () => (await projectsApi.listServices(projectId)).items,
  });

/** Only administrators may do this, because it opens the requests of the service to a project. */
export function useAssignService(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (serviceId: number) => projectsApi.assignService(projectId, serviceId),
    onSuccess: () => refreshServices(queryClient),
  });
}

/** Only for administrators too. */
export function useRemoveService(projectId: number, serviceId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (evenIfDelivered: boolean) =>
      projectsApi.removeService(projectId, serviceId, evenIfDelivered),
    onSuccess: () => refreshServices(queryClient),
  });
}
