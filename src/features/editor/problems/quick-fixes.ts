import type { FlowGraph, Stage, ValidationIssue } from '@/api/types';
import {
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
import { isLongerThanRun } from './problem-text';

/** "At most" is below "at least". Only a person knows which of the two is wrong. */
function hasReversedLimits(stage: Stage): boolean {
  const { min, max } = repetitionOf(stage);
  return max !== null && max < min;
}

export interface QuickFix {
  label: string;
  apply: (graph: FlowGraph) => FlowGraph;
}

/** Someone chose what a cookie cannot do. */
const NEEDS_REDIS = new Set([
  'INVALID_STORAGE ttlMs',
  'INEXACT_REPETITION validator.repeatMax',
  'INEXACT_BRANCH storagePolicy',
  'COOKIE_AFTER_LOOKUP storagePolicy',
]);

function keepInRedis(stageKey: string): QuickFix {
  return {
    label: 'Keep the run in Redis',
    apply: (graph) => updateStage(graph, stageKey, (it) => withStorage(graph, it, 'SERVER')),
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
  if (NEEDS_REDIS.has(problem)) {
    // Not even Redis keeps a run for longer than it lasts.
    return isLongerThanRun(stage) ? null : keepInRedis(stageKey);
  }
  switch (problem) {
    case 'INVALID_RESOLUTION identifier.resolutionPolicy':
      return {
        label: isStart ? 'Start a new run here' : 'Find the run from the cookie',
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
        : keepInRedis(stageKey);
    case 'INVALID_REPETITION validator.repeatMax':
      if (hasReversedLimits(stage)) {
        return null;
      }
      return topology.repeats(stageKey)
        ? {
            label: 'Do not repeat this stage',
            apply: (current) => setRepetition(current, stageKey, null),
          }
        : {
            label: 'Allow the repeat',
            apply: (current) => setRepetition(current, stageKey, repetitionOf(stage)),
          };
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
