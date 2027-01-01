import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectsApi } from '@/api/endpoints';
import { ActionCancelledError } from '@/api/errors';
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

export interface FailedAssignment {
  serviceId: number;
  error: unknown;
}

/**
 * Assigns several services, one after the other, because the server takes one at a time and may ask who the
 * person is. Resolves to those that failed. Assigning a service again changes nothing.
 */
export function useAssignServices(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (serviceIds: readonly number[]) => {
      const failed: FailedAssignment[] = [];
      for (const serviceId of serviceIds) {
        try {
          await projectsApi.assignService(projectId, serviceId);
        } catch (error) {
          if (error instanceof ActionCancelledError) {
            throw error;
          }
          failed.push({ serviceId, error });
        }
      }
      return failed;
    },
    onSettled: () => refreshServices(queryClient),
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
