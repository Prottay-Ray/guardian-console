import type { components, paths } from './schema.gen';

/*
 * Names for the generated types, so that the rest of the console does not depend on how the server
 * calls its classes. Notes explain what null means where the type alone does not say it.
 */

type Schemas = components['schemas'];

export type User = Schemas['UserResponse'];
export type UserRole = User['role'];
export type UserStatus = User['status'];
/** A `passwordLink` of `null` means that email is off, and that nobody created a link yet. */
export type InvitedUser = Schemas['InvitedUserResponse'];

export type Service = Schemas['ManagedServiceResponse'];
export type EntityStatus = Service['status'];
/** Whether instances of a service reach the server, for each environment. */
export type ServiceConnections = Schemas['ServiceConnectionsResponse'];
export type ServiceConnection = ServiceConnections['items'][number];
/** One running copy of a service. Administrators can see from which address it connects. */
export type ServiceInstance = Schemas['ServiceInstanceResponse'];
/** All projects and flows that use a service. What is not `visible` can only be named, not opened. */
export type ServiceUsage = Schemas['ServiceUsageResponse'];
export type ServiceUser = ServiceUsage['projects'][number];
export type UsingFlow = ServiceUser['flows'][number];
export type UsingSetting = UsingFlow['settings'][number];
export type Credential = Schemas['CredentialResponse'];
export type CredentialStatus = Credential['status'];
/** What the secrets of credentials are encrypted with. Only its ID ever leaves the server. */
export type MasterKey = Schemas['MasterKeyResponse'];
export type MasterKeyStatus = MasterKey['status'];
export type AllowedNetworks = Schemas['AllowedNetworkListResponse'];
export type AllowedNetwork = AllowedNetworks['networks'][number];
export type IssuedCredential = Schemas['IssuedCredentialResponse'];
/** The `url` is `null` once it was emailed. Otherwise the administrator passes it on. */
export type PasswordLink = Schemas['PasswordLinkResponse'];
export type PasswordLinkCheck = Schemas['TokenCheckResponse'];
export type AuthOptions = Schemas['AuthOptionsResponse'];

/** What a program asks a person for that wants to sign in as their agent. */
export type AgentConnection = Schemas['AgentConnectionResponse'];
export type AgentConnectionAnswer = Schemas['AgentConnectionAnswerResponse'];
/** `enabled` is false when no coding agent can connect, whatever token it has. */
export type AgentOptions = Schemas['AgentOptionsResponse'];
/**
 * Lets a coding agent act for a person. Without `allFlows`, it reaches only `projects` and `flows`, and nothing
 * when both are empty. A `name` of `null` means that the caller cannot open it.
 */
export type AgentToken = Schemas['AgentTokenResponse'];
export type AgentTokenStatus = AgentToken['status'];
/** Without `projectIds` and `flowIds`, it reaches everything that the person can see, also later. */
export type NewAgentToken = Schemas['CreateAgentTokenRequest'];
export type IssuedAgentToken = Schemas['IssuedAgentTokenResponse'];
/** The coding agent that did something for a person. */
export type Agent = Schemas['AgentResponse'];

/** What someone may do in a project or a flow. Administrators are MANAGER everywhere. */
export type AccessLevel = Schemas['ProjectResponse']['accessLevel'];

/** Sent by the server in order: Development, Staging, Production. */
export type Environment = Schemas['EnvironmentResponse'];
export type EnvironmentType = Environment['type'];

export type Project = Schemas['ProjectResponse'];
/** A service that the flows of a project may use. */
export type ProjectService = Schemas['ProjectServiceResponse'];

export type Member = Schemas['MemberResponse'];
/** An `accessLevel` of `null` means that the person is not a member yet. */
export type MemberCandidate = Schemas['MemberCandidateResponse'];
/** Everything that gives a person access, not only what was given to them here. */
export type PersonAccess = Schemas['PersonAccessResponse'];
export type AccessSource = PersonAccess['grants'][number]['source'];

export type Flow = Schemas['FlowResponse'];
/** In a list. A `health` of `null` means that nothing is known, never that all is well. */
export type FlowListItem = Schemas['FlowListItemResponse'];
/** What does not work in one environment, over all settings of the flow that are on there. */
export type FlowHealth = Schemas['FlowHealthResponse'];
/** `names` has only the first ones, and none for what has no name. `count` is all of them. */
export type CountedNames = Schemas['CountedNamesResponse'];
export type FlowStatus = Flow['status'];
/** What a flow does in an environment. No `audienceIds` means the whole environment. */
export type FlowSetting = Schemas['FlowSettingResponse'];
/** Where the settings of a flow in one environment have arrived, and what does not work there. */
export type FlowRollout = Schemas['FlowRolloutResponse'];
/** Whether the version of a setting has started. While it waits, `newRuns` says what applies instead. */
export type SettingStart = FlowSetting['start'];
/**
 * Who has to be ready before the version of a setting starts. `cancelRestores` is `null` when
 * cancelling removes the setting.
 */
export type SettingRollout = Schemas['SettingRolloutResponse'];
export type ServiceReadiness = Schemas['ServiceReadinessResponse'];
export type MissingInstances = Schemas['MissingInstancesResponse'];
/**
 * How many connected instances of a service already have a setting as it is now. Nothing is known about
 * those that are connected but do not report, so no problem does not mean that all is well.
 */
export type ServiceRollout = Schemas['ServiceRolloutResponse'];
/** Without a stage, it is about the whole version. A newer SDK can send other codes. */
export type InstanceProblem = Schemas['InstanceProblemResponse'];
/** `lastRequestAt` is `null` when no request came in the last 90 days. */
export type StageActivity = Schemas['StageActivityResponse'];
/** Something that connected instances could not do with a version. */
/** What somebody is about to publish. */
export interface PublicationPlan {
  versionId: number;
  audienceIds: readonly string[];
  enforcementMode: EnforcementMode;
}
export type PublicationWarning = Schemas['PublicationWarningResponse'];
/** Another flow that checks the same request. What is not `visible` can only be named, not opened. */
export type OtherFlow = NonNullable<PublicationWarning['otherFlow']>;
export type EnforcementMode = FlowSetting['enforcementMode'];
type FlowListParameters = NonNullable<paths['/api/v1/flows']['get']['parameters']['query']>;
/** What the list of flows can be filtered and sorted by. */
export type FlowListRequest = Omit<FlowListParameters, 'cursor' | 'limit'>;
export type FlowSort = NonNullable<FlowListRequest['sort']>;
export type SortDirection = NonNullable<FlowListRequest['direction']>;
export type FlowVersion = Schemas['VersionResponse'];
export type FlowVersionStatus = FlowVersion['status'];
/** `before` is `null` for a new setting, and `after` is `null` for a removed one. */
export type Publication = Schemas['PublicationResponse'];
export type PublicationState = NonNullable<Publication['after']>;
export type VersionDetail = Schemas['VersionDetailResponse'];
export type VersionDiff = Schemas['VersionDiffResponse'];
export type StageChange = Schemas['StageChangeResponse'];

/** One entry of the audit log. Names are those of today, and `null` for what was deleted. */
export type AuditEvent = Schemas['AuditEventResponse'];
export type AuditAction = AuditEvent['action'];
export type AuditObjectType = AuditEvent['objectType'];
/** Values are `null` where there was nothing, and for descriptions and names of people. */
export type AuditChange = Schemas['AuditChange'];
type AuditListParameters = NonNullable<paths['/api/v1/audit-events']['get']['parameters']['query']>;
export type AuditListRequest = Omit<AuditListParameters, 'cursor' | 'limit'>;

export type FlowGraph = Schemas['FlowGraph'];
export type Connector = Schemas['Connector'];
/** A `contextWhitelist` of `null` keeps all context, an empty list keeps none. */
export type Stage = Schemas['StageNode'];
export type StoragePolicy = NonNullable<Stage['storagePolicy']>;
export type Identifier = Schemas['IdentifierSpec'];
export type ResolutionPolicy = NonNullable<Identifier['resolutionPolicy']>;
/** A `repeatMax` of `null` means unlimited, but once for a stage without a connector to itself. */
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

/** What trying out a flow sends: requests that nobody has to make. */
export type TryRequest = Schemas['TryFlowRequest'];
export type TryStep = Schemas['TrialStep'];
export type HeaderLine = Schemas['HttpHeader'];
export type TryResponse = Schemas['TriedFlowResponse'];
export type TryStepResult = Schemas['TriedStep'];
export type TryRule = NonNullable<TryStepResult['rule']>;
export type BlockedReason = NonNullable<TryStepResult['blockedReason']>;
export type TryRun = Schemas['TriedRun'];
export type TryEvaluation = Schemas['Evaluation'];
export type TryTruth = TryEvaluation['result'];
export type TryLookup = Schemas['TriedLookup'];
export type TryLookupValues = Schemas['LookupValues'];
export type TryRead = Schemas['ExpressionRead'];
