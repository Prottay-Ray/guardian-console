import type { components, paths } from './schema.gen';

/*
 * Names for the generated types, so that the rest of the console does not depend on how the server
 * calls its classes. Notes explain what null means where the type alone does not say it.
 */

type Schemas = components['schemas'];

export type User = Schemas['UserResponse'];
export type UserRole = User['role'];
export type UserStatus = User['status'];

export type Service = Schemas['ManagedServiceResponse'];
export type EntityStatus = Service['status'];
export type Credential = Schemas['CredentialResponse'];
export type CredentialStatus = Credential['status'];
export type IssuedCredential = Schemas['IssuedCredentialResponse'];
export type PasswordLink = Schemas['PasswordLinkResponse'];

export type Flow = Schemas['FlowResponse'];
type FlowListParameters = NonNullable<paths['/api/v1/flows']['get']['parameters']['query']>;
/** What the list of flows can be filtered and sorted by. */
export type FlowListRequest = Omit<FlowListParameters, 'cursor' | 'limit'>;
export type FlowSort = NonNullable<FlowListRequest['sort']>;
export type SortDirection = NonNullable<FlowListRequest['direction']>;
export type FlowVersion = Schemas['VersionResponse'];
export type FlowVersionStatus = FlowVersion['status'];
export type Publication = Schemas['PublicationResponse'];
export type VersionDetail = Schemas['VersionDetailResponse'];
export type VersionDiff = Schemas['VersionDiffResponse'];
export type StageChange = Schemas['StageChangeResponse'];

export type FlowGraph = Schemas['FlowGraph'];
export type EnforcementMode = FlowGraph['enforcementMode'];
export type Connector = Schemas['Connector'];
/** A `contextWhitelist` of `null` keeps all context, an empty list keeps none. */
export type Stage = Schemas['StageNode'];
export type ContextStoragePolicy = NonNullable<Stage['contextStoragePolicy']>;
export type Identifier = Schemas['IdentifierSpec'];
export type ResolutionPolicy = NonNullable<Identifier['resolutionPolicy']>;
/** A `repeatMax` of `null` means unlimited, and so does leaving it out, so it must always be sent. */
export type Validator = Schemas['ValidatorSpec'];

/** Once `stale`, the flow was changed or deleted somewhere else and this session can no longer be saved. */
export type EditorSession = Schemas['EditorSessionResponse'];
/** `flowId` and `baseVersionId` are `null` until the first draft is saved. */
export type EditorSessionSummary = Schemas['EditorSessionSummaryResponse'];

export type ValidationIssue = Schemas['ValidationIssue'];
export type IssueCode = ValidationIssue['code'];
export type ValidationReport = Schemas['ValidationReportResponse'];

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
