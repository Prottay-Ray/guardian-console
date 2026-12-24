import { ACCESS_LABELS } from './access';
import type { AccessLevel, ValidationIssue } from './types';

export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_CURSOR'
  | 'INVALID_PASSWORD_TOKEN'
  | 'INVALID_PASSWORD_CODE'
  | 'EMAIL_DISABLED'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'ACCESS_DENIED'
  | 'REAUTHENTICATION_REQUIRED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'LAST_ADMIN'
  | 'SERVICE_IN_USE'
  | 'ENVIRONMENT_FIXED'
  | 'ENVIRONMENT_IN_USE'
  | 'PROJECT_IN_USE'
  | 'LAST_PROJECT'
  | 'SERVICE_NOT_IN_PROJECT'
  | 'FLOW_ARCHIVED'
  | 'FLOW_PUBLISHED'
  | 'SETTING_EXISTS'
  | 'STALE_EDIT'
  | 'VERSION_NOT_DRAFT'
  | 'VERSION_NOT_FINALIZED'
  | 'NOTHING_ENABLED'
  | 'FLOW_INVALID'
  | 'RATE_LIMITED'
  | 'DEPENDENCY_UNAVAILABLE'
  /** The request never got an answer, so whether it took effect is unknown. */
  | 'NETWORK'
  | 'UNKNOWN';

export interface FieldError {
  field: string;
  message: string;
}

export interface FlowIssues {
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

/** The flows that are on and use a service, or run in an environment. */
export interface FlowsInUse {
  /** At most 20 of them. */
  flows: { id: number; name: string }[];
  /** How many there are in total. */
  flowCount: number;
}

interface ApiErrorDetails {
  code: ErrorCode;
  status: number;
  message: string;
  requestId?: string | null;
  fieldErrors?: FieldError[];
  flowIssues?: FlowIssues | null;
  flowsInUse?: FlowsInUse | null;
  requiredLevel?: AccessLevel | null;
  audienceIds?: string[];
  services?: string[];
}

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly requestId: string | null;
  readonly fieldErrors: FieldError[];
  readonly flowIssues: FlowIssues | null;
  readonly flowsInUse: FlowsInUse | null;
  /** The access level that is missing. */
  readonly requiredLevel: AccessLevel | null;
  /** Audiences that have a setting already. Empty when the whole environment has one. */
  readonly audienceIds: string[];
  /** Names of the services that the other project does not have. */
  readonly services: string[];

  constructor(details: ApiErrorDetails) {
    super(details.message);
    this.name = 'ApiError';
    this.code = details.code;
    this.status = details.status;
    this.requestId = details.requestId ?? null;
    this.fieldErrors = details.fieldErrors ?? [];
    this.flowIssues = details.flowIssues ?? null;
    this.flowsInUse = details.flowsInUse ?? null;
    this.requiredLevel = details.requiredLevel ?? null;
    this.audienceIds = details.audienceIds ?? [];
    this.services = details.services ?? [];
  }

  /** True when trying the same request again later can succeed. */
  get isTransient(): boolean {
    return this.code === 'NETWORK' || this.code === 'RATE_LIMITED' || this.status >= 500;
  }
}

/** The user closed the password dialog, so the action was not carried out. */
export class ActionCancelledError extends Error {
  constructor() {
    super('The action was cancelled');
    this.name = 'ActionCancelledError';
  }
}

export function hasCode(error: unknown, ...codes: ErrorCode[]): error is ApiError {
  return error instanceof ApiError && codes.includes(error.code);
}

export function messageOf(error: unknown): string {
  if (error instanceof ApiError) {
    return error.requiredLevel
      ? `You need ${ACCESS_LABELS[error.requiredLevel]} access for this. Your access may have changed.`
      : error.message;
  }
  return 'Something went wrong. Try again.';
}

/** The text to show for a failed action, or null when the user cancelled it. */
export function failureText(error: unknown): string | null {
  return error === null || error instanceof ActionCancelledError ? null : messageOf(error);
}

interface ProblemDocument {
  code?: ErrorCode;
  detail?: string;
  errors?: unknown[];
  warnings?: unknown[];
  flows?: FlowsInUse['flows'];
  flowCount?: number;
  requiredLevel?: AccessLevel;
  audienceIds?: string[];
  services?: string[];
}

export async function toApiError(response: Response): Promise<ApiError> {
  const problem = await readProblem(response);
  const code = problem.code ?? (response.status === 404 ? 'NOT_FOUND' : 'UNKNOWN');
  // "errors" holds validation issues for FLOW_INVALID and field messages for every other code.
  const isFlowInvalid = code === 'FLOW_INVALID';
  return new ApiError({
    code,
    status: response.status,
    message: problem.detail ?? 'The server could not complete the request. Try again.',
    requestId: response.headers.get('X-Request-ID'),
    fieldErrors: isFlowInvalid ? [] : ((problem.errors ?? []) as FieldError[]),
    flowIssues: isFlowInvalid
      ? {
          errors: (problem.errors ?? []) as ValidationIssue[],
          warnings: (problem.warnings ?? []) as ValidationIssue[],
        }
      : null,
    flowsInUse: problem.flows
      ? { flows: problem.flows, flowCount: problem.flowCount ?? problem.flows.length }
      : null,
    requiredLevel: problem.requiredLevel ?? null,
    audienceIds: problem.audienceIds ?? [],
    services: problem.services ?? [],
  });
}

async function readProblem(response: Response): Promise<ProblemDocument> {
  if (!response.headers.get('Content-Type')?.includes('json')) {
    return {};
  }
  try {
    return (await response.json()) as ProblemDocument;
  } catch {
    return {};
  }
}
