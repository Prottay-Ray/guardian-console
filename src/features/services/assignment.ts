import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectsApi } from '@/api/endpoints';
import { refreshServices, SERVICES_KEY } from './queries';

/** The services that the flows of a project may use, with who assigned them. */
export const assignedServicesQuery = (projectId: number) =>
  queryOptions({
    queryKey: [...SERVICES_KEY, 'assigned', projectId],
    queryFn: async () => (await projectsApi.listServices(projectId)).items,
  });

function useServiceChange(
  projectId: number,
  send: (projectId: number, serviceId: number) => Promise<unknown>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (serviceId: number) => send(projectId, serviceId),
    onSuccess: () => refreshServices(queryClient),
  });
}

export const useAssignService = (projectId: number) =>
  useServiceChange(projectId, projectsApi.assignService);

export const useRemoveService = (projectId: number) =>
  useServiceChange(projectId, projectsApi.removeService);
