import { refreshCsrfToken, request } from './client';
import type {
  AccessLevel,
  AuthOptions,
  Credential,
  EditorSession,
  EditorSessionSummary,
  EnforcementMode,
  EntityStatus,
  Environment,
  Flow,
  FlowGraph,
  FlowListRequest,
  FlowSetting,
  FlowStatus,
  FlowVersion,
  InvitedUser,
  IssuedCredential,
  Member,
  MemberCandidate,
  Page,
  PasswordLink,
  PasswordLinkCheck,
  PersonAccess,
  Project,
  ProjectService,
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

interface NewPassword {
  userId: number;
  token: string;
  /** Only for a link that was emailed. A text, because it can start with 0. */
  code?: string;
  password: string;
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
    request<PasswordLinkCheck>('POST', '/api/v1/auth/set-password/check', {
      json: { userId, token },
    }),
  setPassword: (values: NewPassword) =>
    request<unknown>('POST', '/api/v1/auth/set-password', { json: values }),
  /** What this server offers to people who are not signed in. */
  options: () => request<AuthOptions>('GET', '/api/v1/auth/options'),
  /** Answers the same whether or not the account exists. */
  forgotPassword: (email: string) =>
    request<unknown>('POST', '/api/v1/auth/forgot-password', { json: { email } }),
};

export interface UserChanges {
  displayName?: string;
  role?: UserRole;
  status?: UserStatus;
}

export const usersApi = {
  list: (page: PageRequest) => request<Page<User>>('GET', '/api/v1/users', { query: { ...page } }),
  create: (user: { email: string; displayName: string; role: UserRole }) =>
    request<InvitedUser>('POST', '/api/v1/users', { json: user }),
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
  /** With a project, only the services that its flows may use. */
  list: (page: PageRequest & { projectId?: number }) =>
    request<Page<Service>>('GET', '/api/v1/services', { query: { ...page } }),
  get: (id: number) => request<Service>('GET', '/api/v1/services/{id}', { path: { id } }),
  create: (service: { name: string; description: string }) =>
    request<Service>('POST', '/api/v1/services', { json: service }),
  update: (id: number, changes: ServiceChanges) =>
    request<Service>('PATCH', '/api/v1/services/{id}', { path: { id }, json: changes }),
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
};

export interface NamedThing {
  name: string;
  description: string;
}

export const environmentsApi = {
  list: () => request<{ items: Environment[] }>('GET', '/api/v1/environments'),
  /** The IDs that were used before, to choose from. */
  listAudiences: (id: number) =>
    request<{ audienceIds: string[] }>('GET', '/api/v1/environments/{id}/audiences', {
      path: { id },
    }),
  create: (environment: NamedThing) =>
    request<Environment>('POST', '/api/v1/environments', { json: environment }),
  update: (id: number, changes: Partial<NamedThing> & { status?: EntityStatus }) =>
    request<Environment>('PATCH', '/api/v1/environments/{id}', { path: { id }, json: changes }),
  remove: (id: number) => request<unknown>('DELETE', '/api/v1/environments/{id}', { path: { id } }),
};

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
  removeService: (projectId: number, serviceId: number) =>
    request<unknown>('DELETE', '/api/v1/projects/{projectId}/services/{serviceId}', {
      path: { projectId, serviceId },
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

export interface FlowChanges {
  name?: string;
  description?: string;
  status?: FlowStatus;
  /** Moves the flow. */
  projectId?: number;
}

/** What a flow does in an environment. No `audienceIds` means the whole environment. */
export interface SettingRequest {
  versionId: number;
  audienceIds: string[];
  enforcementMode: EnforcementMode;
  enabled: boolean;
  comment?: string;
}

type SettingReference = Pick<FlowSetting, 'id' | 'environmentId' | 'revision'>;

export const flowsApi = {
  /** A cursor only works with the `sort` and `direction` it came from. */
  list: (list: FlowListRequest & PageRequest) =>
    request<Page<Flow>>('GET', '/api/v1/flows', { query: { ...list } }),
  get: (flowId: number) => request<Flow>('GET', '/api/v1/flows/{flowId}', { path: { flowId } }),
  update: (flowId: number, changes: FlowChanges) =>
    request<Flow>('PATCH', '/api/v1/flows/{flowId}', { path: { flowId }, json: changes }),
  listPublications: (flowId: number, page: PageRequest & { environmentId?: number }) =>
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
};

/** Every request answers with the updated flow. */
export const settingsApi = {
  add: (flowId: number, environmentId: number, setting: SettingRequest) =>
    request<Flow>('POST', '/api/v1/flows/{flowId}/environments/{environmentId}/settings', {
      path: { flowId, environmentId },
      json: setting,
    }),
  /** Replaces all of it, if nobody changed it since that revision. */
  replace: (
    flowId: number,
    { id, environmentId, revision }: SettingReference,
    setting: SettingRequest,
  ) =>
    request<Flow>(
      'PUT',
      '/api/v1/flows/{flowId}/environments/{environmentId}/settings/{settingId}',
      { path: { flowId, environmentId, settingId: id }, json: { revision, ...setting } },
    ),
  remove: (
    flowId: number,
    { id, environmentId, revision }: SettingReference,
    comment: string | undefined,
  ) =>
    request<Flow>(
      'POST',
      '/api/v1/flows/{flowId}/environments/{environmentId}/settings/{settingId}/remove',
      { path: { flowId, environmentId, settingId: id }, json: { revision, comment } },
    ),
};

export type OpenSessionRequest =
  | { name: string; description: string; projectId: number }
  | { flowId: number; baseVersionId?: number };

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
