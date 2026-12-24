import { refreshCsrfToken, request } from './client';
import type {
  Credential,
  EditorSession,
  EditorSessionSummary,
  EntityStatus,
  Flow,
  FlowGraph,
  FlowListRequest,
  FlowVersion,
  IssuedCredential,
  Page,
  PasswordLink,
  Publication,
  Service,
  User,
  UserRole,
  UserStatus,
  ValidationReport,
  VersionDetail,
  VersionDiff,
} from './types';

const MAX_PAGE_SIZE = 100;

export interface PageRequest {
  cursor?: string | null;
  limit?: number;
}

/** For lists that a screen needs as a whole, such as the services to choose from. */
export async function loadAll<T>(loadPage: (page: PageRequest) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await loadPage({ cursor, limit: MAX_PAGE_SIZE });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null);
  return items;
}

export const authApi = {
  me: () => request<User>('GET', '/api/v1/auth/me'),
  signIn: async (email: string, password: string) => {
    await request<unknown>('POST', '/api/v1/auth/login', { form: { email, password } });
    // The token changes at sign-in.
    await refreshCsrfToken();
  },
  signOut: () => request<unknown>('POST', '/api/v1/auth/logout'),
  confirmPassword: (password: string) =>
    request<unknown>('POST', '/api/v1/auth/reauthenticate', { json: { password } }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<unknown>('POST', '/api/v1/auth/change-password', {
      json: { currentPassword, newPassword },
    }),
  checkPasswordLink: (userId: number, token: string) =>
    request<{ usable: boolean }>('POST', '/api/v1/auth/set-password/check', {
      json: { userId, token },
    }),
  setPassword: (userId: number, token: string, password: string) =>
    request<unknown>('POST', '/api/v1/auth/set-password', { json: { userId, token, password } }),
};

export interface UserChanges {
  email?: string;
  displayName?: string;
  role?: UserRole;
  status?: UserStatus;
}

export const usersApi = {
  list: (page: PageRequest) => request<Page<User>>('GET', '/api/v1/users', { query: { ...page } }),
  create: (user: { email: string; displayName: string; role: UserRole }) =>
    request<User>('POST', '/api/v1/users', { json: user }),
  update: (id: number, changes: UserChanges) =>
    request<User>('PATCH', '/api/v1/users/{id}', { path: { id }, json: changes }),
  createPasswordLink: (id: number) =>
    request<PasswordLink>('POST', '/api/v1/users/{id}/password-link', { path: { id } }),
};

/** The server ignores null, so a description is cleared with an empty string. */
export interface ServiceChanges {
  description?: string;
  credentialRotationGracePeriodMs?: number;
  status?: EntityStatus;
}

export const servicesApi = {
  list: (page: PageRequest) =>
    request<Page<Service>>('GET', '/api/v1/services', { query: { ...page } }),
  get: (id: number) => request<Service>('GET', '/api/v1/services/{id}', { path: { id } }),
  create: (service: {
    name: string;
    description: string;
    credentialRotationGracePeriodMs: number;
  }) => request<Service>('POST', '/api/v1/services', { json: service }),
  update: (id: number, changes: ServiceChanges) =>
    request<Service>('PATCH', '/api/v1/services/{id}', { path: { id }, json: changes }),
  listCredentials: (serviceId: number, page: PageRequest) =>
    request<Page<Credential>>('GET', '/api/v1/services/{serviceId}/credentials', {
      path: { serviceId },
      query: { ...page },
    }),
  generateCredential: (serviceId: number) =>
    request<IssuedCredential>('POST', '/api/v1/services/{serviceId}/credentials', {
      path: { serviceId },
    }),
  rotateCredential: (serviceId: number) =>
    request<IssuedCredential>('POST', '/api/v1/services/{serviceId}/credentials/rotate', {
      path: { serviceId },
    }),
  revokeCredential: (serviceId: number, credentialId: number) =>
    request<Credential>('POST', '/api/v1/services/{serviceId}/credentials/{credentialId}/revoke', {
      path: { serviceId, credentialId },
    }),
};

export interface FlowChanges {
  name?: string;
  description?: string;
  status?: EntityStatus;
}

export const flowsApi = {
  /** A cursor only works with the `sort` and `direction` it came from. */
  list: (list: FlowListRequest & PageRequest) =>
    request<Page<Flow>>('GET', '/api/v1/flows', { query: { ...list } }),
  get: (flowId: number) => request<Flow>('GET', '/api/v1/flows/{flowId}', { path: { flowId } }),
  update: (flowId: number, changes: FlowChanges) =>
    request<Flow>('PATCH', '/api/v1/flows/{flowId}', { path: { flowId }, json: changes }),
  listPublications: (flowId: number, page: PageRequest) =>
    request<Page<Publication>>('GET', '/api/v1/flows/{flowId}/publications', {
      path: { flowId },
      query: { ...page },
    }),
  listVersions: (flowId: number, page: PageRequest) =>
    request<Page<FlowVersion>>('GET', '/api/v1/flows/{flowId}/versions', {
      path: { flowId },
      query: { ...page },
    }),
  getVersion: (flowId: number, versionId: number) =>
    request<VersionDetail>('GET', '/api/v1/flows/{flowId}/versions/{versionId}', {
      path: { flowId, versionId },
    }),
  compareVersions: (flowId: number, from: number, to: number) =>
    request<VersionDiff>('GET', '/api/v1/flows/{flowId}/versions/diff', {
      path: { flowId },
      query: { from, to },
    }),
  deleteDraft: (flowId: number, versionId: number) =>
    request<unknown>('DELETE', '/api/v1/flows/{flowId}/versions/{versionId}', {
      path: { flowId, versionId },
    }),
  publish: (flowId: number, versionId: number) =>
    request<Flow>('POST', '/api/v1/flows/{flowId}/versions/{versionId}/publish', {
      path: { flowId, versionId },
    }),
};

export type OpenSessionRequest =
  { name: string; description: string } | { flowId: number; baseVersionId?: number };

export const editorApi = {
  /** The caller's own sessions, most recently changed first. */
  list: () => request<{ items: EditorSessionSummary[] }>('GET', '/api/v1/editor-sessions'),
  open: (target: OpenSessionRequest) =>
    request<EditorSession>('POST', '/api/v1/editor-sessions', { json: target }),
  get: (id: string) =>
    request<EditorSession>('GET', '/api/v1/editor-sessions/{id}', { path: { id } }),
  replaceGraph: (id: string, editRevision: number, graph: FlowGraph) =>
    request<EditorSession>('PUT', '/api/v1/editor-sessions/{id}/graph', {
      path: { id },
      json: { editRevision, graph },
    }),
  validate: (id: string) =>
    request<ValidationReport>('POST', '/api/v1/editor-sessions/{id}/validate', { path: { id } }),
  save: (id: string, editRevision: number) =>
    request<FlowVersion>('POST', '/api/v1/editor-sessions/{id}/save', {
      path: { id },
      json: { editRevision },
    }),
  finalize: (id: string, editRevision: number) =>
    request<FlowVersion>('POST', '/api/v1/editor-sessions/{id}/finalize', {
      path: { id },
      json: { editRevision },
    }),
  discard: (id: string) =>
    request<unknown>('DELETE', '/api/v1/editor-sessions/{id}', { path: { id } }),
};
