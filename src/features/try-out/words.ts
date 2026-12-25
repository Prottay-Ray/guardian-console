import { CircleAlert, CircleCheck, CircleHelp, CircleX, TriangleAlert } from 'lucide-react';
import type { BlockedReason, FlowGraph, Stage, TryRule, TryStepResult } from '@/api/types';
import { nameOf, usesLookup, validatorOf } from '@/features/flow-graph';
import { formatDuration } from '@/lib/format';
import { known } from '@/lib/known';

const STATUS_CODES: Record<BlockedReason, number> = {
  FLOW_VIOLATION: 409,
  FLOW_RUN_NOT_FOUND: 409,
  FLOW_RUN_BUSY: 409,
  FLOW_BODY_TOO_LARGE: 413,
  FLOW_UNAVAILABLE: 503,
};

const OUTCOME_LOOKS = {
  DONE: { Icon: CircleCheck, color: 'text-success' },
  NOT_DONE: { Icon: TriangleAlert, color: 'text-warning' },
  BLOCKED: { Icon: CircleX, color: 'text-danger' },
  // A wrong matcher protects nothing and nobody notices, so this is never green.
  NO_STAGE: { Icon: TriangleAlert, color: 'text-warning' },
  SEVERAL_SERVICES: { Icon: CircleHelp, color: 'text-muted' },
  CANNOT_TRY: { Icon: CircleAlert, color: 'text-muted' },
} as const;

export function lookOf({ outcome }: TryStepResult) {
  return known(OUTCOME_LOOKS, outcome) ?? { Icon: CircleHelp, color: 'text-muted' };
}

export function stageIn(graph: FlowGraph, stageKey: string | null): Stage | undefined {
  return graph.stages.find((stage) => stage.stageKey === stageKey);
}

function nameIn(graph: FlowGraph, stageKey: string | null): string {
  const stage = stageIn(graph, stageKey);
  return stage ? nameOf(stage) : 'The request';
}

/** A few words for the list of requests. */
export function shortOutcome({ outcome, stageKey }: TryStepResult, graph: FlowGraph): string {
  const name = nameIn(graph, stageKey);
  switch (outcome) {
    case 'DONE':
      return name;
    case 'NOT_DONE':
      return `${name} does not count`;
    case 'BLOCKED':
      return `${name} is blocked`;
    case 'NO_STAGE':
      return 'No stage matches';
    case 'SEVERAL_SERVICES':
      return 'Which service?';
    case 'CANNOT_TRY':
      return 'Cannot be tried';
  }
}

export function headline(result: TryStepResult, graph: FlowGraph): string {
  const name = nameIn(graph, result.stageKey);
  switch (result.outcome) {
    case 'DONE':
      return `${name} is done`;
    case 'NOT_DONE':
      return `${name}: the request goes through, but does not count`;
    case 'BLOCKED': {
      const reason = result.blockedReason;
      return `${name} is blocked${reason ? `: ${STATUS_CODES[reason]} ${reason}` : ''}`;
    }
    case 'NO_STAGE':
      return 'No stage matches';
    case 'SEVERAL_SERVICES':
      return 'Stages of several services match';
    case 'CANNOT_TRY':
      return `${name} cannot be tried`;
  }
}

export function explanation(result: TryStepResult, graph: FlowGraph, status: number): string {
  switch (result.outcome) {
    case 'DONE':
      return 'The run goes on from here.';
    case 'NO_STAGE':
      return 'Guardian lets this request through unchecked, so the flow does not protect it.';
    case 'SEVERAL_SERVICES':
      return 'Each service only knows its own stages. Choose the one that gets this request.';
    case 'CANNOT_TRY':
      return cannotTry(stageIn(graph, result.stageKey));
    case 'NOT_DONE':
    case 'BLOCKED':
      return result.rule ? ruleText(result.rule, stageIn(graph, result.stageKey), status) : '';
  }
}

function cannotTry(stage: Stage | undefined): string {
  const policy = stage?.identifier?.resolutionPolicy;
  return policy && usesLookup(policy)
    ? 'It finds its run by lookup, which cannot be tried yet.'
    : 'It has a mistake. Fix the problems of this stage first.';
}

function ruleText(rule: TryRule, stage: Stage | undefined, status: number): string {
  const { delayMinMs, delayMaxMs } = stage ? validatorOf(stage) : { delayMinMs: 0, delayMaxMs: 0 };
  switch (rule) {
    case 'MATCHER':
      return 'A matcher could not read the request. Then Guardian blocks it, even when another stage matches.';
    case 'RUN':
      return 'There is no run to go on with. It has not started or has expired, or the request has no cookie.';
    case 'ORDER':
      return 'The run is at a stage that does not lead here.';
    case 'REPETITION':
      return 'This stage has counted as often as it may.';
    case 'TOO_EARLY':
      return `Too early. This stage is allowed ${formatDuration(delayMinMs)} after the one before.`;
    case 'TOO_LATE':
      return delayMaxMs === null
        ? 'Too late.'
        : `Too late. This stage has to come within ${formatDuration(delayMaxMs)}.`;
    case 'REQUEST_CHECK':
      return 'The request check failed.';
    case 'RESPONSE_CHECK':
      return 'The response check failed.';
    case 'RESPONSE_STATUS':
      return `The application answered ${status}, and only a success counts.`;
  }
}

/** The setting that decided, for a button that leads there. */
export const RULE_SETTINGS: Partial<Record<TryRule, { field: string; label: string }>> = {
  REPETITION: { field: 'validator.repeatMax', label: 'Go to the limit' },
  TOO_EARLY: { field: 'validator.delayMinMs', label: 'Go to the time' },
  TOO_LATE: { field: 'validator.delayMaxMs', label: 'Go to the time' },
  REQUEST_CHECK: { field: 'validator.requestValidator', label: 'Go to this check' },
  RESPONSE_CHECK: { field: 'validator.responseValidator', label: 'Go to this check' },
};
export const MATCHER_SETTING = { field: 'identifier.requestMatcher', label: 'Go to its request' };
