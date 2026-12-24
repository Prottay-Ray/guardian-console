import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { projectsApi } from '@/api/endpoints';

const PROJECTS_KEY = ['projects'] as const;

/** The projects that the user can see, sorted by the server. */
export const projectsQuery = queryOptions({
  queryKey: [...PROJECTS_KEY, 'list'],
  queryFn: async () => (await projectsApi.list()).items,
});

export const projectQuery = (projectId: number) =>
  queryOptions({
    queryKey: [...PROJECTS_KEY, 'one', projectId],
    queryFn: () => projectsApi.get(projectId),
  });

/** Call this after any change to a project. */
export function refreshProjects(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: PROJECTS_KEY });
}

/** Removes a deleted project, so an open page does not ask the server for it again. */
export function forgetProject(queryClient: QueryClient, projectId: number): void {
  queryClient.removeQueries({ queryKey: projectQuery(projectId).queryKey });
}

/** Someone can see a flow without its project. Then the project is not in their list. */
export function useVisibleProject(projectId: number) {
  return useQuery(projectsQuery).data?.find((project) => project.id === projectId);
}
