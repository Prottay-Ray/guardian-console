import { request } from '../client';
import type {
  AccessLevel,
  Member,
  MemberCandidate,
  PersonAccess,
  Project,
  ProjectService,
} from '../types';
import type { NamedThing } from './environments';

export const projectsApi = {
  list: () => request<{ items: Project[] }>('GET', '/api/v1/projects'),
  get: (projectId: number) =>
    request<Project>('GET', '/api/v1/projects/{projectId}', { path: { projectId } }),
  create: (project: NamedThing) => request<Project>('POST', '/api/v1/projects', { json: project }),
  update: (projectId: number, changes: Partial<NamedThing>) =>
    request<Project>('PATCH', '/api/v1/projects/{projectId}', {
      path: { projectId },
      json: changes,
    }),
  remove: (projectId: number) =>
    request<unknown>('DELETE', '/api/v1/projects/{projectId}', { path: { projectId } }),
  listServices: (projectId: number) =>
    request<{ items: ProjectService[] }>('GET', '/api/v1/projects/{projectId}/services', {
      path: { projectId },
    }),
  assignService: (projectId: number, serviceId: number) =>
    request<unknown>('PUT', '/api/v1/projects/{projectId}/services/{serviceId}', {
      path: { projectId, serviceId },
    }),
  /** With `evenIfDelivered`, also while runs of earlier versions still need the service. */
  removeService: (projectId: number, serviceId: number, evenIfDelivered = false) =>
    request<unknown>('DELETE', '/api/v1/projects/{projectId}/services/{serviceId}', {
      path: { projectId, serviceId },
      query: { evenIfDelivered: evenIfDelivered || undefined },
    }),
};

/** People are added to a project, or to a single flow. */
export type MemberTarget = { projectId: number } | { flowId: number };

/** Projects and flows have the same requests for their people. */
export function membersApi(target: MemberTarget) {
  const isProject = 'projectId' in target;
  const path = { ...target };
  const members = isProject
    ? '/api/v1/projects/{projectId}/members'
    : '/api/v1/flows/{flowId}/members';
  const member = isProject
    ? '/api/v1/projects/{projectId}/members/{userId}'
    : '/api/v1/flows/{flowId}/members/{userId}';
  const candidates = isProject
    ? '/api/v1/projects/{projectId}/member-candidates'
    : '/api/v1/flows/{flowId}/member-candidates';
  const access = isProject
    ? '/api/v1/projects/{projectId}/access'
    : '/api/v1/flows/{flowId}/access';
  return {
    list: () => request<{ items: Member[] }>('GET', members, { path }),
    /** Everyone who has access, also through the project or as an administrator. */
    listAccess: () => request<{ items: PersonAccess[] }>('GET', access, { path }),
    /** At most 20 accounts. Administrators are left out, because they have access anyway. */
    findCandidates: (query: string) =>
      request<{ items: MemberCandidate[] }>('GET', candidates, { path, query: { query } }),
    /** Adds a person or changes their level. */
    set: (userId: number, accessLevel: AccessLevel) =>
      request<unknown>('PUT', member, { path: { ...path, userId }, json: { accessLevel } }),
    remove: (userId: number) => request<unknown>('DELETE', member, { path: { ...path, userId } }),
  };
}
