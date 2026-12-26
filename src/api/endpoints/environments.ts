import { request } from '../client';
import type { EntityStatus, Environment } from '../types';

export interface NamedThing {
  name: string;
  description: string;
}

/** Only a staging environment can be protected or not. */
export interface NewEnvironment extends NamedThing {
  protected: boolean;
}

export const environmentsApi = {
  list: () => request<{ items: Environment[] }>('GET', '/api/v1/environments'),
  /** The IDs that were used before, to choose from. */
  listAudiences: (id: number) =>
    request<{ audienceIds: string[] }>('GET', '/api/v1/environments/{id}/audiences', {
      path: { id },
    }),
  create: (environment: NewEnvironment) =>
    request<Environment>('POST', '/api/v1/environments', { json: environment }),
  update: (id: number, changes: Partial<NewEnvironment> & { status?: EntityStatus }) =>
    request<Environment>('PATCH', '/api/v1/environments/{id}', { path: { id }, json: changes }),
  remove: (id: number) => request<unknown>('DELETE', '/api/v1/environments/{id}', { path: { id } }),
};
