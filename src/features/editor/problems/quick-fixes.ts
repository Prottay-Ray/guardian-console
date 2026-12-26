import type { FlowGraph, Stage, ValidationIssue } from '@/api/types';
import {
  freeStageName,
  hasReversedLimits,
  isLongerThanRun,
  repetitionOf,
  setRepetition,
  topologyOf,
  updateStage,
  withIdentifier,
  withoutStorage,
  withPolicy,
  withStorage,
  withValidator,
} from '@/features/flow-graph';

export interface QuickFix {
  label: string;
  apply: (graph: FlowGraph) => FlowGraph;
}

/** Someone chose what client-side storage cannot do. */
const NEEDS_SERVER_SIDE = new Set([
  'INVALID_STORAGE ttlMs',
  'INEXACT_REPETITION validator.repeatMax',
  'INEXACT_BRANCH storagePolicy',
  'COOKIE_AFTER_LOOKUP storagePolicy',
]);

function keepServerSide(stageKey: string): QuickFix {
  return {
    label: 'Keep the run server-side',
    apply: (graph) => updateStage(graph, stageKey, (it) => withStorage(graph, it, 'SERVER')),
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
  if (NEEDS_SERVER_SIDE.has(problem)) {
    // Even server-side, no run is kept for longer than it lasts.
    return isLongerThanRun(stage) ? null : keepServerSide(stageKey);
  }
  switch (problem) {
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
    case 'DUPLICATE_NAME name':
      return anotherName(graph, stage);
    case 'INVALID_STORAGE storagePolicy':
      return {
        label: 'Clear storage settings',
        apply: (current) => updateStage(current, stageKey, (it) => withoutStorage(current, it)),
      };
    case 'INVALID_STORAGE identifier.indexParams':
      return topology.roleOf(stageKey) === 'end'
        ? {
            label: 'Clear storage settings',
            apply: (current) => updateStage(current, stageKey, (it) => withoutStorage(current, it)),
          }
        : keepServerSide(stageKey);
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
