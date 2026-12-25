/*
 * What trying out a flow sends and receives. Written by hand until the OpenAPI document of
 * guardian-server has it.
 */

export interface HeaderLine {
  name: string;
  value: string;
}

export interface TryStep {
  /** Since the request before. */
  afterMs: number;
  /** `null` lets the server find the service. */
  serviceId: number | null;
  sendsCookie: boolean;
  request: { method: string; target: string; headers: HeaderLine[]; body: string };
  response: { status: number; headers: HeaderLine[]; body: string };
  /** What the application puts into the context at this request. */
  stores: Record<string, unknown>;
}

export interface TryRequest {
  /** Begins with a run that is at this stage already. */
  startAfter: { stageKey: string; context: Record<string, unknown> } | null;
  steps: TryStep[];
}

export type TryOutcome =
  'DONE' | 'NOT_DONE' | 'BLOCKED' | 'NO_STAGE' | 'SEVERAL_SERVICES' | 'CANNOT_TRY';

export type TryRule =
  | 'MATCHER'
  | 'RUN'
  | 'ORDER'
  | 'REPETITION'
  | 'TOO_EARLY'
  | 'TOO_LATE'
  | 'REQUEST_CHECK'
  | 'RESPONSE_CHECK'
  | 'RESPONSE_STATUS';

export type BlockedReason =
  | 'FLOW_VIOLATION'
  | 'FLOW_RUN_NOT_FOUND'
  | 'FLOW_RUN_BUSY'
  | 'FLOW_BODY_TOO_LARGE'
  | 'FLOW_UNAVAILABLE';

export type TryTruth = 'TRUE' | 'FALSE' | 'ERROR' | 'NOT_NEEDED';

export interface TryRead {
  name: string;
  value?: unknown;
  missing?: boolean;
}

/** One of the conditions that `&&` joins, by its position in the expression. */
export interface TryPart {
  start: number;
  end: number;
  result: TryTruth;
  reads: TryRead[];
}

export interface TryEvaluation {
  result: TryTruth;
  parts: TryPart[];
}

export interface TryRun {
  stageKey: string;
  stageCount: number;
  storagePolicy: 'CLIENT' | 'SERVER';
  expiresAfterMs: number;
  context: Record<string, unknown>;
  removedFromContext: string[];
}

export interface TryStepResult {
  outcome: TryOutcome;
  /** `null` when none matches, or when a matcher itself failed. */
  stageKey: string | null;
  blockedReason: BlockedReason | null;
  rule: TryRule | null;
  /** How the matchers of the closest stages went. */
  matchers: { stageKey: string; evaluation: TryEvaluation }[];
  check: TryEvaluation | null;
  runAfter: TryRun | null;
}

export interface TryResponse {
  /** `null` for a version. */
  editRevision: number | null;
  steps: TryStepResult[];
}
