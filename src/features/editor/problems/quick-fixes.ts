import type { FlowGraph, Stage, ValidationIssue } from '@/api/types';
import {
  asLastStage,
  freeStageName,
  hasReversedLimits,
  isLongerThanRun,
  parseMatcher,
  pathProblem,
  repetitionOf,
  setRepetition,
  topologyOf,
  updateStage,
  withIdentifier,
  withPolicy,
  withStorage,
  withValidator,
  writeMatcher,
} from '@/features/flow-graph';

export interface QuickFix {
  label: string;
  apply: (graph: FlowGraph) => FlowGraph;
}

/** Someone chose what client-side storage cannot do. */
const NEEDS_SERVER_SIDE = new Set([
  'INVALID_STORAGE ttlMs',
  'INEXACT_REPETITION validator.repeatMax',
  'COOKIE_AFTER_LOOKUP storagePolicy',
]);

function keepServerSide(stageKey: string): QuickFix {
  return {
    label: 'Keep the run server-side',
    apply: (graph) => updateStage(graph, stageKey, (it) => withStorage(graph, it, 'SERVER')),
  };
}

/** The first of the next stages that happens then stops the others. */
function nextServerSide(stageKey: string, next: readonly string[]): QuickFix {
  return {
    label: 'Use server-side at every next stage',
    apply: (graph) =>
      next
        .filter((key) => key !== stageKey)
        .reduce(
          (changed, key) =>
            updateStage(changed, key, (it) => ({ ...it, storagePolicy: 'SERVER' as const })),
          graph,
        ),
  };
}

function clearForLastStage(stageKey: string): QuickFix {
  return {
    label: 'Clear storage settings',
    apply: (graph) => updateStage(graph, stageKey, (it) => asLastStage(graph, it)),
  };
}

function anotherName({ stages }: FlowGraph, stage: Stage): QuickFix {
  const others = stages.filter((it) => it !== stage);
  const name = freeStageName(others, stage.name ?? undefined);
  return {
    label: `Call this one “${name}”`,
    apply: (graph) => updateStage(graph, stage.stageKey, (it) => ({ ...it, name })),
  };
}

function repetitionFix(stage: Stage, repeats: boolean): QuickFix | null {
  if (hasReversedLimits(stage)) {
    return null;
  }
  const { stageKey } = stage;
  return repeats
    ? {
        label: 'Do not repeat this stage',
        apply: (graph) => setRepetition(graph, stageKey, null),
      }
    : {
        label: 'Allow the repeat',
        apply: (graph) => setRepetition(graph, stageKey, repetitionOf(stage)),
      };
}

/** A part such as :id that an expression takes as it stands. No real request has it. */
function anyValueFix(stage: Stage): QuickFix | null {
  const match = parseMatcher(stage.identifier?.requestMatcher ?? '');
  if (!match || pathProblem(match)?.kind !== 'literal') {
    return null;
  }
  const requestMatcher = writeMatcher({ ...match, storedPath: undefined });
  return {
    label: 'Let any value fit',
    apply: (graph) =>
      updateStage(graph, stage.stageKey, (it) => withIdentifier(graph, it, { requestMatcher })),
  };
}

function storageFix(field: string | null, stageKey: string, isLast: boolean): QuickFix | null {
  if (isLast || field === 'storagePolicy') {
    return clearForLastStage(stageKey);
  }
  return field === 'identifier.indexParams' ? keepServerSide(stageKey) : null;
}

/**
 * Fixes with only one sensible outcome. They depend on the issue code and field, never on the
 * message, because messages may change at any time.
 */
export function quickFix(issue: ValidationIssue, graph: FlowGraph): QuickFix | null {
  const { code, field, stageKey } = issue;
  if (stageKey === null) {
    return null;
  }
  const stage = graph.stages.find((it) => it.stageKey === stageKey);
  if (!stage) {
    return null;
  }
  const topology = topologyOf(graph);
  const isStart = topology.roleOf(stageKey) === 'start';
  const problem = `${code} ${field ?? ''}`;
  const isLast = topology.roleOf(stageKey) === 'end';
  if (NEEDS_SERVER_SIDE.has(problem) && !isLast) {
    // Even server-side, no run is kept for longer than it lasts.
    return isLongerThanRun(stage) ? null : keepServerSide(stageKey);
  }
  if (code === 'INVALID_STORAGE') {
    return storageFix(field, stageKey, isLast);
  }
  switch (problem) {
    case 'INEXACT_BRANCH storagePolicy':
      return nextServerSide(stageKey, topology.successorsOf(stageKey));
    case 'INVALID_RESOLUTION identifier.resolutionPolicy':
      return {
        label: isStart ? 'Start a new run here' : 'Let the client send the run',
        apply: (current) =>
          updateStage(current, stageKey, (it) =>
            withPolicy(current, it, isStart ? 'INITIALIZE' : 'COOKIE_ONLY'),
          ),
      };
    case 'INVALID_RESOLUTION identifier.lookupParams':
      return {
        label: 'Remove the lookup values',
        apply: (current) =>
          updateStage(current, stageKey, (it) =>
            withIdentifier(current, it, { lookupParams: null }),
          ),
      };
    case 'INVALID_EXPRESSION identifier.requestMatcher':
      return anyValueFix(stage);
    case 'DUPLICATE_NAME name':
      return anotherName(graph, stage);
    case 'INVALID_REPETITION validator.repeatMax':
      return repetitionFix(stage, topology.repeats(stageKey));
    case 'INVALID_TIMING validator.delayMinMs':
      return isStart
        ? {
            label: 'Remove the time limits',
            apply: (current) =>
              updateStage(current, stageKey, (it) =>
                withValidator(it, { delayMinMs: 0, delayMaxMs: null }),
              ),
          }
        : null;
    default:
      return null;
  }
}
