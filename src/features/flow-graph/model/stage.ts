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
  /** An old or stolen state needs a certain end. */
  clientSideTtlMs: 24 * 3_600_000,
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

const DEFAULT_TTL_MS = 30 * 60_000;

/** What a stage begins with once another one follows it. The canvas shows the time at once. */
export function defaultStorage(stage: Stage): Pick<Stage, 'storagePolicy' | 'ttlMs'> {
  return { storagePolicy: looksUpRun(stage) ? 'SERVER' : 'CLIENT', ttlMs: DEFAULT_TTL_MS };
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

/** Such a stage cannot leave the run to the client: whoever sends the request would get the run. */
export function looksUpRun({ identifier }: Stage): boolean {
  return Boolean(identifier?.resolutionPolicy && usesLookup(identifier.resolutionPolicy));
}

/**
 * The server refuses lookup values on a stage that does not look anything up, and client-side storage
 * on one that does.
 */
export function withPolicy(graph: FlowGraph, stage: Stage, policy: ResolutionPolicy): Stage {
  if (!usesLookup(policy)) {
    return withIdentifier(graph, stage, { resolutionPolicy: policy, lookupParams: null });
  }
  const changed = withIdentifier(graph, stage, { resolutionPolicy: policy });
  return changed.storagePolicy === 'CLIENT' ? withStorage(graph, changed, 'SERVER') : changed;
}

/** Only a run that is kept server-side can be found through an index, or last longer than a day. */
export function withStorage(graph: FlowGraph, stage: Stage, policy: StoragePolicy): Stage {
  if (policy === 'SERVER') {
    return { ...stage, storagePolicy: policy };
  }
  const ttlMs = stage.ttlMs === null ? null : Math.min(stage.ttlMs, LIMITS.clientSideTtlMs);
  const stored = { ...stage, storagePolicy: policy, ttlMs };
  return stage.identifier?.indexParams
    ? withIdentifier(graph, stored, { indexParams: null })
    : stored;
}

export function withoutStorage(graph: FlowGraph, stage: Stage): Stage {
  const cleared = { ...stage, storagePolicy: null, ttlMs: null, contextWhitelist: null };
  return stage.identifier?.indexParams
    ? withIdentifier(graph, cleared, { indexParams: null })
    : cleared;
}

/**
 * A last stage passes nothing on, so the server refuses every setting there but one: server-side
 * storage, which then only remembers that the stage happened.
 */
export function asLastStage(graph: FlowGraph, stage: Stage): Stage {
  const cleared = withoutStorage(graph, stage);
  return stage.storagePolicy === 'SERVER' ? { ...cleared, storagePolicy: 'SERVER' } : cleared;
}

/** Whether a stage keeps something that a last stage cannot keep. */
export function keepsForNext(stage: Stage): boolean {
  return stage.storagePolicy === 'CLIENT' || hasStorageSettings({ ...stage, storagePolicy: null });
}

/** Once another stage follows, a stage needs a place and a time. What somebody chose stays. */
export function readyForNext(stage: Stage): Stage {
  if (!hasStorageSettings(stage)) {
    return { ...stage, ...defaultStorage(stage) };
  }
  return keepsForNext(stage) ? stage : { ...stage, ttlMs: DEFAULT_TTL_MS };
}

/** The opposite, when no stage follows any more. Only what nobody chose goes away. */
export function withoutDefaults(graph: FlowGraph, stage: Stage): Stage {
  if (hasDefaultStorage(stage)) {
    return withoutStorage(graph, stage);
  }
  const isOnlyServerSide = !keepsForNext({ ...stage, ttlMs: null });
  return stage.storagePolicy === 'SERVER' && stage.ttlMs === DEFAULT_TTL_MS && isOnlyServerSide
    ? { ...stage, ttlMs: null }
    : stage;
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

/** Whether two graphs treat every request the same, wherever their stages are on the canvas. */
export function sameBehavior(a: FlowGraph, b: FlowGraph): boolean {
  return sameGraph(withoutPlaces(a), withoutPlaces(b));
}

function withoutPlaces(graph: FlowGraph): FlowGraph {
  return {
    ...graph,
    stages: graph.stages.map((it) => ({ ...it, positionX: 0, positionY: 0 })),
  };
}

function canonical(graph: FlowGraph): string {
  return JSON.stringify([
    graph.contextPropagationEnabled,
    graph.sharesRequests,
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

/** The server and the tests of an application see no difference between names that agree in this. */
const comparable = (name: string | null) => (name ?? '').trim().toLowerCase();

/** A name that no other stage has. It is the wanted one, with a number when that is taken. */
export function freeStageName(stages: readonly Stage[], wanted = 'New stage'): string {
  const taken = new Set(stages.map(({ name }) => comparable(name)));
  const base = wanted.trim().replace(/ \d+$/, '');
  let name = wanted.trim();
  for (let number = 2; taken.has(comparable(name)); number += 1) {
    const suffix = ` ${number}`;
    name = `${base.slice(0, LIMITS.nameLength - suffix.length)}${suffix}`;
  }
  return name;
}
