import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectsApi } from '@/api/endpoints';
import { refreshServices } from '@/features/services';
import { projectQuery } from './queries';

/** The services that the flows of a project may use, with who assigned them. */
export const assignedServicesQuery = (projectId: number) =>
  queryOptions({
    queryKey: [...projectQuery(projectId).queryKey, 'services'],
    queryFn: async () => (await projectsApi.listServices(projectId)).items,
  });

function useServiceChange(
  projectId: number,
  send: (projectId: number, serviceId: number) => Promise<unknown>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (serviceId: number) => send(projectId, serviceId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: assignedServicesQuery(projectId).queryKey }),
        // The editor offers the services of the project.
        refreshServices(queryClient),
      ]),
  });
}

export const useAssignService = (projectId: number) =>
  useServiceChange(projectId, projectsApi.assignService);

export const useRemoveService = (projectId: number) =>
  useServiceChange(projectId, projectsApi.removeService);
