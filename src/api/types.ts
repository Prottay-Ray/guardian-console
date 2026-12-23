import type { components } from './schema.gen';

/*
 * The server's OpenAPI document does not mark response fields as required or nullable, so the
 * response types are written here. The checks at the end fail the build when a field is added to or
 * removed from the server contract.
 */

export type UserRole = 'ADMIN' | 'EDITOR' | 'VIEWER';
export type UserStatus = 'INVITED' | 'ACTIVE' | 'INACTIVE';
export type EntityStatus = 'ACTIVE' | 'INACTIVE';
export type EnforcementMode = 'DISABLED' | 'MONITOR' | 'ENFORCE';
export type FlowVersionStatus = 'DRAFT' | 'FINALIZED';
export type ContextStoragePolicy = 'CLIENT' | 'SERVER';
export type ResolutionPolicy =
  'INITIALIZE' | 'COOKIE_ONLY' | 'IDENTIFIER_ONLY' | 'COOKIE_OR_IDENTIFIER';
export type CredentialStatus = 'ACTIVE' | 'RETIRING' | 'REVOKED';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface User {
  id: number;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
  modifiedAt: string;
}

export interface Service {
  id: number;
  name: string;
  description: string | null;
  status: EntityStatus;
  credentialRotationGracePeriodMs: number;
  createdAt: string;
  modifiedAt: string;
}

export interface Credential {
  id: number;
  type: 'HMAC' | 'API_KEY';
  status: CredentialStatus;
  validFrom: string;
  expiresAt: string | null;
  revokedAt: string | null;
  createdBy: number | null;
  revokedBy: number | null;
  createdAt: string;
}

export interface IssuedCredential {
  credentialId: number;
  serviceName: string;
  secret: string;
}

export interface PasswordLink {
  url: string;
  expiresAt: string;
}

export interface Flow {
  id: number;
  name: string;
  description: string | null;
  status: EntityStatus;
  publishedVersionId: number | null;
  publishedBy: number | null;
  publishedAt: string | null;
  createdAt: string;
  modifiedAt: string;
}

export interface FlowVersion {
  id: number;
  flowId: number;
  version: number;
  revision: number;
  status: FlowVersionStatus;
  contextPropagationEnabled: boolean;
  enforcementMode: EnforcementMode;
  createdBy: number | null;
  modifiedBy: number | null;
  createdAt: string;
  modifiedAt: string;
}

export interface Publication {
  id: number;
  flowVersionId: number;
  previousVersionId: number | null;
  publishedBy: number;
  publishedAt: string;
}

export interface Identifier {
  requestMatcher: string | null;
  resolutionPolicy: ResolutionPolicy | null;
  lookupParams: string | null;
  indexParams: string | null;
}

export interface Validator {
  delayMinMs: number;
  delayMaxMs: number | null;
  repeatMin: number;
  /** `null` means unlimited, so this must always be sent. */
  repeatMax: number | null;
  requestValidator: string | null;
  responseValidator: string | null;
}

export interface Stage {
  stageKey: string;
  serviceId: number | null;
  name: string | null;
  type: 'API';
  contextStoragePolicy: ContextStoragePolicy | null;
  ttlMs: number | null;
  /** `null` keeps all context, an empty list keeps none. */
  contextWhitelist: string[] | null;
  positionX: number;
  positionY: number;
  identifier: Identifier | null;
  validator: Validator | null;
}

export interface Connector {
  fromStageKey: string;
  toStageKey: string;
}

export interface FlowGraph {
  contextPropagationEnabled: boolean;
  enforcementMode: EnforcementMode;
  stages: Stage[];
  connectors: Connector[];
}

export interface VersionDetail {
  version: FlowVersion;
  graph: FlowGraph;
}

export interface EditorSession {
  id: string;
  flowId: number | null;
  flowName: string;
  flowDescription: string | null;
  baseVersionId: number | null;
  baseRevision: number | null;
  editRevision: number;
  /** A newer version of the flow exists, so this session can no longer be saved. */
  stale: boolean;
  graph: FlowGraph;
  createdAt: string;
  expiresAt: string;
}

export type IssueCode = NonNullable<components['schemas']['ValidationIssue']['code']>;

export interface ValidationIssue {
  code: IssueCode;
  message: string;
  stageKey: string | null;
  field: string | null;
}

export interface ValidationReport {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  valid: boolean;
}

export interface StageChange {
  stageKey: string;
  changedFields: string[];
  from: Stage;
  to: Stage;
}

export interface VersionDiff {
  changedSettings: string[];
  addedStages: Stage[];
  removedStages: Stage[];
  changedStages: StageChange[];
  addedConnectors: Connector[];
  removedConnectors: Connector[];
}

type Schemas = components['schemas'];
type SameKeys<A, B> = [keyof A] extends [keyof B]
  ? [keyof B] extends [keyof A]
    ? true
    : ['missing here', Exclude<keyof B, keyof A>]
  : ['missing on the server', Exclude<keyof A, keyof B>];
type AllTrue<T extends true[]> = T;

export type ContractChecks = AllTrue<
  [
    SameKeys<User, Schemas['UserResponse']>,
    SameKeys<Service, Schemas['ManagedServiceResponse']>,
    SameKeys<Credential, Schemas['CredentialResponse']>,
    SameKeys<IssuedCredential, Schemas['IssuedCredentialResponse']>,
    SameKeys<PasswordLink, Schemas['PasswordLinkResponse']>,
    SameKeys<Flow, Schemas['FlowResponse']>,
    SameKeys<FlowVersion, Schemas['VersionResponse']>,
    SameKeys<Publication, Schemas['PublicationResponse']>,
    SameKeys<Identifier, Schemas['IdentifierSpec']>,
    SameKeys<Validator, Schemas['ValidatorSpec']>,
    SameKeys<Stage, Schemas['StageNode']>,
    SameKeys<Connector, Schemas['Connector']>,
    SameKeys<FlowGraph, Schemas['FlowGraph']>,
    SameKeys<VersionDetail, Schemas['VersionDetailResponse']>,
    SameKeys<EditorSession, Schemas['EditorSessionResponse']>,
    SameKeys<ValidationIssue, Schemas['ValidationIssue']>,
    SameKeys<ValidationReport, Schemas['ValidationReportResponse']>,
    SameKeys<StageChange, Schemas['StageChangeResponse']>,
    SameKeys<VersionDiff, Schemas['VersionDiffResponse']>,
  ]
>;
