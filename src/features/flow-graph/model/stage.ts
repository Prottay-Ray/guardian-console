import type {
  StoragePolicy,
  FlowGraph,
  Identifier,
  ResolutionPolicy,
  Stage,
  Validator,
} from '@/api/types';
import { topologyOf } from './topology';

export const LIMITS = {
  nameLength: 128,
  stages: 200,
  connectors: 2000,
  expressionLength: 4096,
  /** An old or stolen cookie needs a certain end. */
  cookieTtlMs: 24 * 3_600_000,
  /** Every run ends this long after it started. */
  runMs: 30 * 86_400_000,
} as const;

/** What the server assumes for a stage without a validator. */
export const DEFAULT_VALIDATOR: Validator = {
  delayMinMs: 0,
  delayMaxMs: null,
  repeatMin: 1,
  repeatMax: 1,
  requestValidator: null,
  responseValidator: null,
};

/** What a stage begins with once another one follows it. The canvas shows the time at once. */
export function defaultStorage(stage: Stage): Pick<Stage, 'storagePolicy' | 'ttlMs'> {
  return { storagePolicy: looksUpRun(stage) ? 'SERVER' : 'CLIENT', ttlMs: 30 * 60_000 };
}

export function hasDefaultStorage(stage: Stage): boolean {
  const defaults = defaultStorage(stage);
  return (
    stage.storagePolicy === defaults.storagePolicy &&
    stage.ttlMs === defaults.ttlMs &&
    stage.contextWhitelist === null &&
    !stage.identifier?.indexParams
  );
}

export function validatorOf(stage: Stage): Validator {
  return stage.validator ?? DEFAULT_VALIDATOR;
}

export function nameOf(stage: Stage): string {
  return stage.name?.trim() ? stage.name : 'Unnamed stage';
}

/**
 * The run policy a stage most likely needs. It is only a suggestion until the user fills in the
 * matcher, because the server refuses to store an identifier without one.
 */
export function suggestedPolicy(graph: FlowGraph, stageKey: string): ResolutionPolicy {
  const role = topologyOf(graph).roleOf(stageKey);
  const isFirst = role === 'unconnected' && graph.stages[0]?.stageKey === stageKey;
  return role === 'start' || isFirst ? 'INITIALIZE' : 'COOKIE_ONLY';
}

export type IdentifierChanges = Partial<Identifier>;

export function withIdentifier(graph: FlowGraph, stage: Stage, changes: IdentifierChanges): Stage {
  const current: Identifier = stage.identifier ?? {
    requestMatcher: null,
    resolutionPolicy: null,
    lookupParams: null,
    indexParams: null,
  };
  const next: Identifier = {
    requestMatcher: blankToNull(changes.requestMatcher, current.requestMatcher),
    resolutionPolicy: changes.resolutionPolicy ?? current.resolutionPolicy,
    lookupParams: blankToNull(changes.lookupParams, current.lookupParams),
    indexParams: blankToNull(changes.indexParams, current.indexParams),
  };
  const suggestion = suggestedPolicy(graph, stage.stageKey);
  const hasExpression =
    next.requestMatcher !== null || next.lookupParams !== null || next.indexParams !== null;
  if (!hasExpression && (next.resolutionPolicy === null || next.resolutionPolicy === suggestion)) {
    return { ...stage, identifier: null };
  }
  return {
    ...stage,
    identifier: { ...next, resolutionPolicy: next.resolutionPolicy ?? suggestion },
  };
}

export function withValidator(stage: Stage, changes: Partial<Validator>): Stage {
  const current = validatorOf(stage);
  const next: Validator = {
    ...current,
    ...changes,
    requestValidator: blankToNull(changes.requestValidator, current.requestValidator),
    responseValidator: blankToNull(changes.responseValidator, current.responseValidator),
  };
  return { ...stage, validator: isDefaultValidator(next) ? null : next };
}

function isDefaultValidator(validator: Validator): boolean {
  return (Object.keys(DEFAULT_VALIDATOR) as (keyof Validator)[]).every(
    (field) => validator[field] === DEFAULT_VALIDATOR[field],
  );
}

export function usesLookup(policy: ResolutionPolicy): boolean {
  return policy === 'IDENTIFIER_ONLY' || policy === 'COOKIE_OR_IDENTIFIER';
}

/** Such a stage cannot pass the run on in a cookie: whoever sends the request would get the run. */
export function looksUpRun({ identifier }: Stage): boolean {
  return Boolean(identifier?.resolutionPolicy && usesLookup(identifier.resolutionPolicy));
}

/**
 * The server refuses lookup values on a stage that does not look anything up, and a cookie on one that
 * does.
 */
export function withPolicy(graph: FlowGraph, stage: Stage, policy: ResolutionPolicy): Stage {
  if (!usesLookup(policy)) {
    return withIdentifier(graph, stage, { resolutionPolicy: policy, lookupParams: null });
  }
  const changed = withIdentifier(graph, stage, { resolutionPolicy: policy });
  return changed.storagePolicy === 'CLIENT' ? withStorage(graph, changed, 'SERVER') : changed;
}

/** Only a run in Redis can be found through an index, or last longer than a cookie. */
export function withStorage(graph: FlowGraph, stage: Stage, policy: StoragePolicy): Stage {
  if (policy === 'SERVER') {
    return { ...stage, storagePolicy: policy };
  }
  const ttlMs = stage.ttlMs === null ? null : Math.min(stage.ttlMs, LIMITS.cookieTtlMs);
  const stored = { ...stage, storagePolicy: policy, ttlMs };
  return stage.identifier?.indexParams
    ? withIdentifier(graph, stored, { indexParams: null })
    : stored;
}

/** An end stage passes nothing on, so the server refuses all of these settings there. */
export function withoutStorage(graph: FlowGraph, stage: Stage): Stage {
  const cleared = { ...stage, storagePolicy: null, ttlMs: null, contextWhitelist: null };
  return stage.identifier?.indexParams
    ? withIdentifier(graph, cleared, { indexParams: null })
    : cleared;
}

export function hasStorageSettings(stage: Stage): boolean {
  return (
    stage.storagePolicy !== null ||
    stage.ttlMs !== null ||
    stage.contextWhitelist !== null ||
    Boolean(stage.identifier?.indexParams)
  );
}

function blankToNull(value: string | null | undefined, fallback: string | null): string | null {
  if (value === undefined) {
    return fallback;
  }
  return value?.trim() ? value : null;
}

/**
 * Compares what two graphs mean. The server fills in defaults and removes duplicate connectors, so
 * a stored graph can look different from the one that was sent.
 */
export function sameGraph(a: FlowGraph, b: FlowGraph): boolean {
  return a === b || canonical(a) === canonical(b);
}

function canonical(graph: FlowGraph): string {
  return JSON.stringify([
    graph.contextPropagationEnabled,
    graph.stages.map(canonicalStage).sort(),
    [...new Set(graph.connectors.map((it) => `${it.fromStageKey}>${it.toStageKey}`))].sort(),
  ]);
}

function canonicalStage(stage: Stage): string {
  const validator = validatorOf(stage);
  const identifier = stage.identifier;
  return JSON.stringify([
    stage.stageKey,
    stage.serviceId,
    stage.name,
    stage.storagePolicy,
    stage.ttlMs,
    stage.contextWhitelist,
    stage.positionX,
    stage.positionY,
    identifier && [
      identifier.requestMatcher,
      identifier.resolutionPolicy,
      identifier.lookupParams,
      identifier.indexParams,
    ],
    (Object.keys(DEFAULT_VALIDATOR) as (keyof Validator)[]).map((field) => validator[field]),
  ]);
}

/** A name for a new stage that no other one has. */
export function freeStageName(graph: FlowGraph): string {
  const names = new Set(graph.stages.map((stage) => stage.name));
  let name = 'New stage';
  for (let number = 2; names.has(name); number += 1) {
    name = `New stage ${number}`;
  }
  return name;
}
