import type {
  AuditEvent,
  Credential,
  EditorSession,
  EditorSessionSummary,
  Environment,
  Flow,
  FlowListItem,
  FlowSetting,
  FlowVersion,
  Member,
  PersonAccess,
  Project,
  Publication,
  PublicationState,
  Service,
  ServiceConnection,
  ServiceConnections,
  ServiceInstance,
  User,
} from '@/api/types';
import { versionStart } from './start-records';

/*
 * Records the way Guardian sends them. Tests change only the fields they are about.
 */

const CREATED = '2026-01-01T00:00:00Z';

export function user(changes: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'editor@example.test',
    displayName: 'Eli Editor',
    role: 'MEMBER',
    status: 'ACTIVE',
    linked: false,
    emergency: false,
    lastLoginAt: CREATED,
    createdAt: CREATED,
    modifiedAt: CREATED,
    ...changes,
  };
}

export function flow(changes: Partial<Flow> = {}): Flow {
  return {
    id: 3,
    name: 'Booking checkout',
    description: null,
    status: 'ACTIVE',
    project: { id: 1, name: 'Main' },
    accessLevel: 'EDITOR',
    settings: [],
    newestVersion: { id: 7, version: 1, status: 'FINALIZED', modifiedAt: CREATED },
    createdAt: CREATED,
    modifiedAt: CREATED,
    ...changes,
  };
}

/** On nowhere, so there is nothing to say about how it works. */
export function flowListItem(changes: Partial<FlowListItem> = {}): FlowListItem {
  return { ...flow(), health: [], ...changes };
}

export function flowVersion(changes: Partial<FlowVersion> = {}): FlowVersion {
  return {
    id: 7,
    flowId: 3,
    version: 1,
    revision: 0,
    status: 'FINALIZED',
    contextPropagationEnabled: true,
    sharesRequests: false,
    randomId: '7a000000-0000-4000-8000-000000000001',
    createdBy: 2,
    createdByName: 'Asha Admin',
    modifiedBy: 2,
    modifiedByName: 'Asha Admin',
    modifiedByAgent: null,
    createdAt: CREATED,
    modifiedAt: CREATED,
    ...changes,
  };
}

export function publicationState(changes: Partial<PublicationState> = {}): PublicationState {
  return {
    versionId: 7,
    version: 1,
    audienceIds: [],
    enforcementMode: 'MONITOR',
    enabled: true,
    ...changes,
  };
}

export function setting(changes: Partial<FlowSetting> = {}): FlowSetting {
  return {
    id: 11,
    environmentId: 1,
    revision: 0,
    versionId: 7,
    version: 1,
    audienceIds: [],
    enforcementMode: 'MONITOR',
    enabled: true,
    publishedAt: CREATED,
    publishedBy: 2,
    publishedByName: 'Asha Admin',
    modifiedAt: CREATED,
    modifiedBy: 2,
    modifiedByName: 'Asha Admin',
    publishedByAgent: null,
    modifiedByAgent: null,
    start: versionStart(),
    ...changes,
  };
}

export function environment(changes: Partial<Environment> = {}): Environment {
  return {
    id: 1,
    name: 'Development',
    description: null,
    type: 'DEVELOPMENT',
    protected: false,
    status: 'ACTIVE',
    createdAt: CREATED,
    modifiedAt: CREATED,
    ...changes,
  };
}

/** In the order in which the server sends them. */
export const ENVIRONMENTS: Environment[] = [
  environment(),
  environment({ id: 2, name: 'Staging', type: 'STAGING' }),
  environment({ id: 3, name: 'Production', type: 'PRODUCTION', protected: true }),
];

export function project(changes: Partial<Project> = {}): Project {
  return {
    id: 1,
    name: 'Main',
    description: null,
    accessLevel: 'EDITOR',
    flowCount: 1,
    serviceCount: 1,
    memberCount: 2,
    lastActivityAt: CREATED,
    createdAt: CREATED,
    modifiedAt: CREATED,
    ...changes,
  };
}

export function member(changes: Partial<Member> = {}): Member {
  return {
    userId: 4,
    email: 'vera@example.test',
    displayName: 'Vera Viewer',
    status: 'ACTIVE',
    accessLevel: 'VIEWER',
    modifiedAt: CREATED,
    modifiedBy: 2,
    modifiedByName: 'Asha Admin',
    ...changes,
  };
}

export function personAccess(changes: Partial<PersonAccess> = {}): PersonAccess {
  return {
    userId: 2,
    email: 'asha@example.test',
    displayName: 'Asha Admin',
    status: 'ACTIVE',
    accessLevel: 'MANAGER',
    grants: [{ source: 'ADMINISTRATOR', accessLevel: 'MANAGER' }],
    ...changes,
  };
}

export function publication(changes: Partial<Publication> = {}): Publication {
  return {
    id: 1,
    settingId: 11,
    environmentId: 1,
    before: null,
    after: publicationState(),
    comment: null,
    publishedBy: 2,
    publishedByName: 'Asha Admin',
    publishedByAgent: null,
    publishedAt: CREATED,
    ...changes,
  };
}

export function editorSession(graph: EditorSession['graph']): EditorSession {
  return {
    id: 'session-1',
    projectId: 1,
    flowId: 3,
    flowName: 'Booking checkout',
    flowDescription: null,
    baseVersionId: 7,
    baseRevision: 0,
    editRevision: 1,
    stale: false,
    graph,
    createdAt: CREATED,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  };
}

/** A session with unsaved changes that is open for another hour. */
export function openSession(changes: Partial<EditorSessionSummary> = {}): EditorSessionSummary {
  return {
    id: 'session-1',
    flowId: 3,
    flowName: 'Booking checkout',
    baseVersionId: 7,
    stale: false,
    hasUnsavedChanges: true,
    createdAt: CREATED,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    ...changes,
  };
}

export function service(changes: Partial<Service> = {}): Service {
  return {
    id: 5,
    name: 'booking-service',
    description: null,
    status: 'ACTIVE',
    credentialRotationGracePeriodMs: 86_400_000,
    createdAt: CREATED,
    modifiedAt: CREATED,
    ...changes,
  };
}

export function credential(changes: Partial<Credential> = {}): Credential {
  return {
    id: 1,
    environmentId: 1,
    status: 'ACTIVE',
    expiresAt: null,
    revokedAt: null,
    createdBy: 2,
    createdByName: 'Asha Admin',
    revokedBy: null,
    revokedByName: null,
    createdAt: CREATED,
    ...changes,
  };
}

/** Nothing is connected anywhere, unless told otherwise. */
export function connections(changes: Partial<ServiceConnection>[] = []): ServiceConnections {
  return {
    serverUrl: null,
    items: ENVIRONMENTS.map(({ id }) => ({
      environmentId: id,
      connectedInstances: 0,
      lastSeenAt: null,
      ...changes.find((it) => it.environmentId === id),
    })),
  };
}

export function instance(changes: Partial<ServiceInstance> = {}): ServiceInstance {
  return {
    id: 'booking-1',
    connected: true,
    lastSeenAt: CREATED,
    address: '10.1.0.7',
    audienceId: null,
    credentialId: 1,
    sdkName: 'guardian-java-sdk',
    sdkVersion: '1.0.0',
    ...changes,
  };
}

/** Asha signed in, unless told otherwise. */
export function auditEvent(changes: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: 100,
    at: CREATED,
    action: 'SIGNED_IN',
    actorType: 'PERSON',
    actorId: 2,
    actorName: 'Asha Admin',
    agentTokenId: null,
    agentName: null,
    address: '10.1.0.9',
    affectedUserId: null,
    affectedUserName: null,
    objectType: 'USER',
    objectId: null,
    objectName: null,
    objectDeleted: false,
    systemPart: null,
    environmentId: null,
    environmentName: null,
    version: null,
    publicationId: null,
    requestId: null,
    changes: [],
    ...changes,
  };
}
