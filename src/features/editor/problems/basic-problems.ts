import type { FlowGraph, ValidationIssue } from '@/api/types';
import { validatorOf } from '@/features/flow-graph';

/**
 * True for problems the server finds before it looks at the flow as a whole. While there are any,
 * it does not report the others yet.
 */
export function isBasic(issue: ValidationIssue, graph: FlowGraph): boolean {
  const stage = graph.stages.find((it) => it.stageKey === issue.stageKey);
  const limits = stage && validatorOf(stage);
  switch (issue.code) {
    case 'UNKNOWN_SERVICE':
    case 'INVALID_VALUE':
      return true;
    case 'REQUIRED':
      return [
        'name',
        'serviceId',
        'identifier.requestMatcher',
        'identifier.resolutionPolicy',
      ].includes(issue.field ?? '');
    case 'INVALID_RESOLUTION':
      return issue.field === 'identifier.lookupParams';
    // The same codes are also used for problems between stages. These are about one stage alone.
    case 'INVALID_TIMING':
      return isReversed(limits?.delayMinMs, limits?.delayMaxMs);
    case 'INVALID_REPETITION':
      return isReversed(limits?.repeatMin, limits?.repeatMax);
    default:
      return false;
  }
}

function isReversed(min: number | undefined, max: number | null | undefined): boolean {
  return min !== undefined && typeof max === 'number' && max < min;
}
