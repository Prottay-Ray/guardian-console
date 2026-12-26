import { ACCESS_LABELS } from './access';
import { serverText } from './server-text';
import type { components } from './schema.gen';
import type { AccessLevel, ValidationIssue } from './types';
import { textFor } from '@/lib/known';

type Schemas = components['schemas'];

/** Every form of an error that the server documents. The code tells them apart. */
type Problem =
  | Schemas['Problem']
  | Schemas['InvalidRequestProblem']
  | Schemas['FlowInvalidProblem']
  | Schemas['AccessDeniedProblem']
  | Schemas['SettingExistsProblem']
  | Schemas['ServiceInUseProblem']
  | Schemas['ServiceStillDeliveredProblem']
  | Schemas['EnvironmentInUseProblem']
  | Schemas['ServiceNotInProjectProblem']
  | Schemas['TooMuchWorkProblem'];

export type ErrorCode =
  | Problem['code']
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

/** Earlier versions with a service, whose runs have not ended yet. */
export interface StillDelivered {
  /** At most 20 of them. */
  versions: {
    flowId: number;
    flowName: string;
    version: number;
    environmentId: number;
    environmentName: string;
    deliveredUntil: string;
  }[];
  /** How many there are in total. */
  versionCount: number;
}

interface ApiErrorDetails {
  code: ErrorCode;
  status: number;
  message: string;
  requestId?: string | null;
  fieldErrors?: FieldError[];
  flowIssues?: FlowIssues | null;
  flowsInUse?: FlowsInUse | null;
  stillDelivered?: StillDelivered | null;
  requiredLevel?: AccessLevel | null;
  audienceIds?: string[];
  services?: string[];
  retryAfterSeconds?: number;
}

/** What to wait when the server does not say it. */
const DEFAULT_RETRY_SECONDS = 2;

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly requestId: string | null;
  readonly fieldErrors: FieldError[];
  readonly flowIssues: FlowIssues | null;
  readonly flowsInUse: FlowsInUse | null;
  readonly stillDelivered: StillDelivered | null;
  /** The access level that is missing. */
  readonly requiredLevel: AccessLevel | null;
  /** Audiences that have a setting already. Empty when the whole environment has one. */
  readonly audienceIds: string[];
  /** Names of the services that the other project does not have. */
  readonly services: string[];
  /** When trying again makes sense, in milliseconds since 1970. Only of use when the server is busy. */
  readonly retryAt: number;

  constructor(details: ApiErrorDetails) {
    super(details.message);
    this.name = 'ApiError';
    this.code = details.code;
    this.status = details.status;
    this.requestId = details.requestId ?? null;
    this.fieldErrors = details.fieldErrors ?? [];
    this.flowIssues = details.flowIssues ?? null;
    this.flowsInUse = details.flowsInUse ?? null;
    this.stillDelivered = details.stillDelivered ?? null;
    this.requiredLevel = details.requiredLevel ?? null;
    this.audienceIds = details.audienceIds ?? [];
    this.services = details.services ?? [];
    this.retryAt = Date.now() + (details.retryAfterSeconds ?? DEFAULT_RETRY_SECONDS) * 1000;
  }

  /** True when trying the same request again later can succeed. */
  get isTransient(): boolean {
    return this.code === 'NETWORK' || this.code === 'RATE_LIMITED' || this.status >= 500;
  }
}

/** The user did not confirm who they are, so the action was not carried out. */
export class ActionCancelledError extends Error {
  constructor() {
    super('The action was cancelled');
    this.name = 'ActionCancelledError';
  }
}

export function hasCode(error: unknown, ...codes: ErrorCode[]): error is ApiError {
  return error instanceof ApiError && codes.includes(error.code);
}

/** Guardian has too much to check at the moment. Nothing is wrong with what was sent. */
export function isServerBusy(error: unknown): error is ApiError {
  return hasCode(error, 'SERVER_BUSY');
}

export function messageOf(error: unknown): string {
  if (error instanceof ApiError) {
    return error.requiredLevel
      ? `You need ${textFor(ACCESS_LABELS, error.requiredLevel)} access for this. Your access may have changed.`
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
  versions?: StillDelivered['versions'];
  versionCount?: number;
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
    message: problem.detail
      ? serverText(problem.detail)
      : 'The server could not complete the request. Try again.',
    requestId: response.headers.get('X-Request-ID'),
    retryAfterSeconds: Number(response.headers.get('Retry-After')) || undefined,
    fieldErrors: isFlowInvalid
      ? []
      : ((problem.errors ?? []) as FieldError[]).map((it) => ({
          ...it,
          message: serverText(it.message),
        })),
    flowIssues: isFlowInvalid
      ? {
          errors: (problem.errors ?? []) as ValidationIssue[],
          warnings: (problem.warnings ?? []) as ValidationIssue[],
        }
      : null,
    flowsInUse: problem.flows
      ? { flows: problem.flows, flowCount: problem.flowCount ?? problem.flows.length }
      : null,
    stillDelivered: problem.versions
      ? {
          versions: problem.versions,
          versionCount: problem.versionCount ?? problem.versions.length,
        }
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
