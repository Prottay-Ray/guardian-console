import { CircleAlert, CircleCheck, CircleHelp, CircleX, TriangleAlert } from 'lucide-react';
import type { BlockedReason, FlowGraph, Stage, TryRule, TryStepResult } from '@/api/types';
import { nameOf, validatorOf } from '@/features/flow-graph';
import { formatDuration } from '@/lib/format';
import { inWords, known } from '@/lib/known';
import { statusOf, type StepDraft } from './model/steps';

const STATUS_CODES: Record<BlockedReason, number> = {
  FLOW_VIOLATION: 409,
  FLOW_RUN_NOT_FOUND: 409,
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

const UNKNOWN_TEXT = 'This console does not know it yet, because guardian-server is newer.';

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
    default:
      return inWords(outcome);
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
      const status = reason && known(STATUS_CODES, reason);
      return [`${name} is blocked`, reason && [status, reason].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join(': ');
    }
    case 'NO_STAGE':
      return 'No stage matches';
    case 'SEVERAL_SERVICES':
      return 'Stages of several services match';
    case 'CANNOT_TRY':
      return `${name} cannot be tried`;
    default:
      return inWords(result.outcome);
  }
}

export function explanation(result: TryStepResult, graph: FlowGraph, step: StepDraft): string {
  switch (result.outcome) {
    case 'DONE':
      return result.lookup?.result === 'FOUND'
        ? 'A lookup found the run, and this stage counts.'
        : result.runAfter
          ? 'The run goes on from here.'
          : 'No run goes on after it.';
    case 'NO_STAGE':
      return 'Guardian lets this request through unchecked, so the flow does not protect it.';
    case 'SEVERAL_SERVICES':
      return 'Each service only knows its own stages. Choose the one that gets this request.';
    case 'CANNOT_TRY':
      return cannotTry(result.rule);
    case 'NOT_DONE':
    case 'BLOCKED':
      return whyNot(result, stageIn(graph, result.stageKey), step);
    default:
      return UNKNOWN_TEXT;
  }
}

function cannotTry(rule: TryRule | null): string {
  switch (rule) {
    case 'RESOLUTION':
      return 'How it finds its run is not set yet, or has a mistake.';
    case 'STORAGE':
      return 'Another stage follows, but it does not say yet where and how long the run is kept.';
    case 'MATCHER':
      return 'The expression that recognizes its request has a mistake.';
    case 'REQUEST_CHECK':
      return 'Its request check has a mistake.';
    case 'RESPONSE_CHECK':
      return 'Its response check has a mistake.';
    default:
      return 'It has a mistake. Fix the problems of this stage first.';
  }
}

/** Why an expression could not read a part of a request. It decides nothing when no expression reads that. */
export function unreadableParts({ outcome, rule, request, response }: TryStepResult): string[] {
  return [
    ...(outcome !== 'DONE' && request.path === null
      ? [
          'Guardian does not read a path with “.” or “..” in it, so every expression about the path fails.',
        ]
      : []),
    ...(outcome !== 'DONE' && request.bodyProblem !== null
      ? [bodyProblem('request', request.bodyProblem)]
      : []),
    ...(rule === 'RESPONSE_CHECK' && response && response.bodyProblem !== null
      ? [bodyProblem('response', response.bodyProblem)]
      : []),
  ];
}

function bodyProblem(of: 'request' | 'response', problem: 'UNSUPPORTED_TYPE' | 'INVALID_JSON') {
  return problem === 'INVALID_JSON'
    ? `The body of the ${of} is not valid JSON, so no expression can read it.`
    : `Guardian cannot read the body of the ${of}. The header Content-Type has to say that it is JSON${of === 'request' ? ' or a form' : ''}.`;
}

/** The sender learns less than whoever builds the flow, so the panel says both. */
function whyNot(result: TryStepResult, stage: Stage | undefined, step: StepDraft): string {
  const { lookup, rule, outcome } = result;
  if (rule === 'RUN' && !result.runExpired) {
    return noRunText(lookup, stage, step);
  }
  const text = ruleText(result, stage, statusOf(step));
  return lookup?.result === 'FOUND' && outcome === 'BLOCKED'
    ? `A lookup found the run. ${text} The sender only gets FLOW_RUN_NOT_FOUND, so that nobody can find out which values exist.`
    : text;
}

function noRunText(
  lookup: TryStepResult['lookup'],
  stage: Stage | undefined,
  { sendsCookie }: StepDraft,
): string {
  switch (lookup?.result) {
    case 'NO_VALUES':
      return 'There was nothing to look up, because the values could not be taken from the request.';
    case 'SEVERAL_RUNS':
      return `${lookup.runs.filter(({ found }) => found).length} runs have the values of this request. Guardian never guesses, so it takes none. Use a value that is new for every run.`;
    case 'NO_RUN':
      return lookup.runs.length === 0
        ? 'There is no run to find yet. The requests of the stages before have to come first.'
        : 'No run has the values of this request.';
    default:
      return !sendsCookie && stage?.identifier?.resolutionPolicy === 'COOKIE_ONLY'
        ? 'The request has no cookie, and this stage finds its run only with one. For a webhook, let it look up the run.'
        : 'There is no run to go on with. It has not started, or the request has no cookie.';
  }
}

function ruleText({ rule }: TryStepResult, stage: Stage | undefined, status: number): string {
  const { delayMinMs, delayMaxMs } = stage ? validatorOf(stage) : { delayMinMs: 0, delayMaxMs: 0 };
  switch (rule) {
    case 'MATCHER':
      return 'A matcher could not read the request. Then Guardian blocks it, even when another stage matches.';
    case 'RUN':
      return 'The time of the run was over before this request.';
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
      return `The response has the status ${status}. Without a response check, only a status below 400 counts.`;
    default:
      return rule ? `The rule that decided is “${inWords(rule)}”. ${UNKNOWN_TEXT}` : '';
  }
}

/** The setting that decided, for a button that leads there. */
const RULE_SETTINGS: Partial<Record<TryRule, { field: string; label: string }>> = {
  REPETITION: { field: 'validator.repeatMax', label: 'Go to the limit' },
  TOO_EARLY: { field: 'validator.delayMinMs', label: 'Go to the time' },
  TOO_LATE: { field: 'validator.delayMaxMs', label: 'Go to the time' },
  REQUEST_CHECK: { field: 'validator.requestValidator', label: 'Go to this check' },
  RESPONSE_CHECK: { field: 'validator.responseValidator', label: 'Go to this check' },
  RESOLUTION: { field: 'identifier.resolutionPolicy', label: 'Go to this setting' },
  STORAGE: { field: 'storagePolicy', label: 'Go to this setting' },
};
export const MATCHER_SETTING = { field: 'identifier.requestMatcher', label: 'Go to its request' };

/** Null where the values of a lookup have buttons of their own. */
export function settingFor(
  { rule, lookup }: TryStepResult,
  stage: Stage | undefined,
  { sendsCookie }: StepDraft,
) {
  if (rule === 'RUN') {
    return !lookup && !sendsCookie && stage?.identifier?.resolutionPolicy === 'COOKIE_ONLY'
      ? RULE_SETTINGS.RESOLUTION
      : null;
  }
  return rule === 'MATCHER' ? MATCHER_SETTING : rule && RULE_SETTINGS[rule];
}
