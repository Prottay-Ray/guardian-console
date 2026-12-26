import { request } from '../client';
import type {
  AllowedNetwork,
  AllowedNetworks,
  Credential,
  EntityStatus,
  IssuedCredential,
  Page,
  Service,
  ServiceConnections,
  ServiceInstance,
  ServiceUsage,
} from '../types';
import type { PageRequest } from './paging';

/** The server ignores null, so a description is cleared with an empty string. */
export interface ServiceChanges {
  description?: string;
  credentialRotationGracePeriodMs?: number;
  status?: EntityStatus;
  /** Deactivates it although runs of earlier versions still need it. */
  evenIfDelivered?: boolean;
}

export const servicesApi = {
  /** With a project, only the services that its flows may use. */
  list: (page: PageRequest & { projectId?: number }) =>
    request<Page<Service>>('GET', '/api/v1/services', { query: { ...page } }),
  get: (id: number) => request<Service>('GET', '/api/v1/services/{id}', { path: { id } }),
  create: (service: { name: string; description: string }) =>
    request<Service>('POST', '/api/v1/services', { json: service }),
  update: (id: number, changes: ServiceChanges) =>
    request<Service>('PATCH', '/api/v1/services/{id}', { path: { id }, json: changes }),
  getUsage: (id: number) =>
    request<ServiceUsage>('GET', '/api/v1/services/{id}/usage', { path: { id } }),
  listCredentials: (serviceId: number, page: PageRequest) =>
    request<Page<Credential>>('GET', '/api/v1/services/{serviceId}/credentials', {
      path: { serviceId },
      query: { ...page },
    }),
  generateCredential: (serviceId: number, environmentId: number) =>
    request<IssuedCredential>('POST', '/api/v1/services/{serviceId}/credentials', {
      path: { serviceId },
      json: { environmentId },
    }),
  rotateCredential: (serviceId: number, environmentId: number) =>
    request<IssuedCredential>('POST', '/api/v1/services/{serviceId}/credentials/rotate', {
      path: { serviceId },
      json: { environmentId },
    }),
  revokeCredential: (serviceId: number, credentialId: number) =>
    request<Credential>('POST', '/api/v1/services/{serviceId}/credentials/{credentialId}/revoke', {
      path: { serviceId, credentialId },
    }),
  getConnections: (serviceId: number) =>
    request<ServiceConnections>('GET', '/api/v1/services/{serviceId}/connections', {
      path: { serviceId },
    }),
  /** Those of the last hour, or only the latest one when it is older. For administrators. */
  listInstances: (serviceId: number, environmentId: number) =>
    request<{ items: ServiceInstance[] }>(
      'GET',
      '/api/v1/services/{serviceId}/environments/{environmentId}/instances',
      { path: { serviceId, environmentId } },
    ),
  /** From where the service may connect. An empty list allows every network. */
  listNetworks: (serviceId: number, environmentId: number) =>
    request<AllowedNetworks>(
      'GET',
      '/api/v1/services/{serviceId}/environments/{environmentId}/allowed-networks',
      { path: { serviceId, environmentId } },
    ),
  /** Replaces the whole list, if nobody changed it since that revision. */
  replaceNetworks: (
    serviceId: number,
    environmentId: number,
    revision: string,
    networks: AllowedNetwork[],
  ) =>
    request<AllowedNetworks>(
      'PUT',
      '/api/v1/services/{serviceId}/environments/{environmentId}/allowed-networks',
      { path: { serviceId, environmentId }, json: { revision, networks } },
    ),
};
