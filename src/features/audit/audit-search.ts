import type { AuditAction, AuditListRequest, AuditObjectType } from '@/api/types';
import { parseId } from '@/lib/ids';

/** What people look for, instead of the names that the server gives to each action. */
export const ACTIVITIES = {
  'sign-ins': {
    label: 'Sign-ins and passwords',
    actions: [
      'SIGNED_IN',
      'EMERGENCY_SIGNED_IN',
      'SIGN_IN_FAILED',
      'SIGNED_OUT',
      'SIGN_IN_FAILURES_OMITTED',
      'PASSWORD_CHECK_FAILED',
      'PASSWORD_CHANGED',
      'PASSWORD_LINK_CREATED',
      'PASSWORD_LINK_REQUESTED',
      'PASSWORD_SET',
    ],
  },
  access: {
    label: 'Users and access',
    actions: [
      'USER_CREATED',
      'USER_UPDATED',
      'USER_LINKED',
      'PROJECT_MEMBER_SET',
      'PROJECT_MEMBER_REMOVED',
      'FLOW_MEMBER_SET',
      'FLOW_MEMBER_REMOVED',
      'AGENT_TOKEN_CREATED',
      'AGENT_TOKEN_REVOKED',
    ],
  },
  publishing: {
    label: 'What runs where',
    actions: [
      'SETTING_CREATED',
      'SETTING_UPDATED',
      'SETTING_REMOVED',
      'VERSION_STARTED',
      'VERSION_STARTED_ANYWAY',
      'PUBLICATION_CANCELLED',
    ],
  },
  flows: {
    label: 'Flows and versions',
    actions: [
      'FLOW_CREATED',
      'FLOW_UPDATED',
      'FLOW_DELETED',
      'DRAFT_SAVED',
      'DRAFT_DELETED',
      'VERSION_FINALIZED',
    ],
  },
  services: {
    label: 'Services and credentials',
    actions: [
      'SERVICE_CREATED',
      'SERVICE_UPDATED',
      'CREDENTIAL_ISSUED',
      'CREDENTIAL_ROTATED',
      'CREDENTIAL_REVOKED',
      'ALLOWED_NETWORKS_REPLACED',
      'SECRETS_RE_ENCRYPTED',
      'PROJECT_SERVICE_ADDED',
      'PROJECT_SERVICE_REMOVED',
    ],
  },
  places: {
    label: 'Projects and environments',
    actions: [
      'PROJECT_CREATED',
      'PROJECT_UPDATED',
      'PROJECT_DELETED',
      'ENVIRONMENT_CREATED',
      'ENVIRONMENT_UPDATED',
      'ENVIRONMENT_DELETED',
    ],
  },
} as const satisfies Record<string, { label: string; actions: readonly AuditAction[] }>;

export type Activity = keyof typeof ACTIVITIES;
export const ACTIVITY_NAMES = Object.keys(ACTIVITIES) as Activity[];

/** The things that have a page with a link to their entries. */
const OBJECTS = {
  flow: 'FLOW',
  service: 'SERVICE',
  project: 'PROJECT',
} as const satisfies Record<string, AuditObjectType>;

export type AuditObjectName = keyof typeof OBJECTS;
export const OBJECT_NAMES = Object.keys(OBJECTS) as AuditObjectName[];

/** What the address of the audit log keeps. Only one of the objects is set. */
export interface AuditSearch extends Partial<Record<AuditObjectName, number | undefined>> {
  /** Everything that someone did, and everything that was done to their account or access. */
  person?: number | undefined;
  activity?: Activity | undefined;
  /** What the coding agent with this token did. */
  agent?: number | undefined;
  environment?: number | undefined;
  /** Days such as 2026-01-31, in the time zone of the browser. Both are included. */
  from?: string | undefined;
  to?: string | undefined;
}

export const NO_FILTERS = {
  person: undefined,
  activity: undefined,
  agent: undefined,
  environment: undefined,
  from: undefined,
  to: undefined,
  flow: undefined,
  service: undefined,
  project: undefined,
} satisfies AuditSearch;

/** Names what it ignores as `undefined`, because the router keeps values that are left out. */
export function parseAuditSearch(search: Record<string, unknown>): AuditSearch {
  const object = OBJECT_NAMES.find((name) => numericId(search[name]) !== undefined);
  return {
    ...NO_FILTERS,
    person: numericId(search.person),
    activity: ACTIVITY_NAMES.find((name) => name === search.activity),
    agent: numericId(search.agent),
    environment: numericId(search.environment),
    from: day(search.from),
    to: day(search.to),
    ...(object && { [object]: numericId(search[object]) }),
  };
}

export function hasFilters(search: AuditSearch): boolean {
  return Object.values(search).some((value) => value !== undefined);
}

/** The filters for the server, except the person, who needs two requests. */
export function toRequest(search: AuditSearch): AuditListRequest {
  const { activity, agent, environment, from, to } = search;
  const object = OBJECT_NAMES.find((name) => search[name] !== undefined);
  return {
    ...(activity && { action: [...ACTIVITIES[activity].actions] }),
    ...(agent !== undefined && { agentTokenId: agent }),
    ...(environment !== undefined && { environmentId: environment }),
    ...(from && { from: startOf(from, 0) }),
    // The server leaves out the end itself, so it is the beginning of the next day.
    ...(to && { to: startOf(to, 1) }),
    ...(object && { objectType: OBJECTS[object], objectId: search[object] }),
  };
}

function startOf(date: string, daysLater: number): string {
  // Without a time zone, the text would be read as UTC.
  const start = new Date(`${date}T00:00:00`);
  start.setDate(start.getDate() + daysLater);
  return start.toISOString();
}

function day(value: unknown): string | undefined {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00`))
    ? value
    : undefined;
}

function numericId(value: unknown): number | undefined {
  return typeof value === 'number' ? parseId(value) : undefined;
}
