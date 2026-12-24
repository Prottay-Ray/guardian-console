import type {
  Credential,
  EditorSessionSummary,
  Flow,
  FlowVersion,
  Publication,
  Service,
  User,
} from '@/api/types';

/*
 * Records the way Guardian sends them. Tests change only the fields they are about.
 */

const CREATED = '2026-01-01T00:00:00Z';

export function user(changes: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'editor@example.test',
    displayName: 'Eli Editor',
    role: 'EDITOR',
    status: 'ACTIVE',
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
    publishedVersionId: null,
    publishedVersion: null,
    publishedBy: null,
    publishedByName: null,
    publishedAt: null,
    newestVersion: { id: 7, version: 1, status: 'FINALIZED', modifiedAt: CREATED },
    createdAt: CREATED,
    modifiedAt: CREATED,
    ...changes,
  };
}

export function flowVersion(changes: Partial<FlowVersion> = {}): FlowVersion {
  return {
    id: 7,
    flowId: 3,
    version: 1,
    revision: 0,
    status: 'FINALIZED',
    contextPropagationEnabled: true,
    enforcementMode: 'ENFORCE',
    createdBy: 2,
    createdByName: 'Asha Admin',
    modifiedBy: 2,
    modifiedByName: 'Asha Admin',
    createdAt: CREATED,
    modifiedAt: CREATED,
    ...changes,
  };
}

export function publication(changes: Partial<Publication> = {}): Publication {
  return {
    id: 1,
    flowVersionId: 7,
    previousVersionId: null,
    publishedBy: 2,
    publishedByName: 'Asha Admin',
    publishedAt: CREATED,
    ...changes,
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
    type: 'HMAC',
    status: 'ACTIVE',
    validFrom: CREATED,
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
