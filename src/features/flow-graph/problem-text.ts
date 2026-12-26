import { serverText } from '@/api/server-text';
import type { FlowGraph, Stage, ValidationIssue } from '@/api/types';
import { formatDuration } from '@/lib/format';
import { unfinishedText } from './expressions/unfinished';
import { repetitionOf } from './model/edits';
import { LIMITS, nameOf, validatorOf } from './model/stage';
import { stagesBefore } from './model/timing';
import { topologyOf } from './model/topology';

/**
 * What the server says in the names of its fields, in the words of the settings. Of everything else,
 * only the values of the API are replaced, because it knows details such as the names of other stages.
 */
const TEXTS: Record<string, string> = {
  'REQUIRED name': 'Give this stage a name',
  'DUPLICATE_NAME name':
    'Another stage has the same name. The tests of an application find a stage by its name',
  'REQUIRED serviceId': 'Choose the service that receives this request',
  'REQUIRED identifier': 'Say which request this stage is, with its method and path',
  'REQUIRED identifier.requestMatcher': 'Say which request this stage is, with its method and path',
  'REQUIRED identifier.resolutionPolicy': 'Choose how this request finds its run',
  'REQUIRED identifier.lookupParams': 'Add the values that find the run',
  'REQUIRED storagePolicy': 'Choose where to keep the run: client-side or server-side',
  'REQUIRED ttlMs': 'Set how long to keep the run for the next stage',
  'INVALID_STORAGE storagePolicy': 'The run ends at this stage, so it cannot have storage settings',
  'INVALID_STORAGE ttlMs':
    'Client-side, a run is kept for at most 24 hours, so that an old or stolen state ends for certain. Shorten the time, or keep the run server-side',
  'INEXACT_REPETITION validator.repeatMax':
    'This stage can be repeated more often than its limit, by sending an older state again. Keep the run server-side to count exactly',
  'INEXACT_BRANCH storagePolicy':
    'A client that sends an older state again can take more than one of the next stages. Keep the run server-side, so that only one of them counts',
  'COOKIE_AFTER_LOOKUP storagePolicy':
    'This stage finds its run by lookup. Kept client-side, the run would go to whoever sends the request. Keep the run server-side',
  'SERVER_STORAGE_AT_START storagePolicy':
    'Every request to this stage adds a run to the store of your services, so anyone who can send it can fill that store. Keep the run client-side until you know who sends the request, and server-side from the first critical stage on. If only signed-in users or your own services can send it, you can leave it',
  'UNKNOWN_SERVICE serviceId': 'This service does not exist. Choose another one',
  'INVALID_RESOLUTION identifier.lookupParams':
    'This stage has values to look up its run, but does not look it up. Remove the values, or choose a way to find the run that uses them',
  'UNRESOLVABLE_LOOKUP identifier.lookupParams':
    'The run cannot be looked up after every stage that leads here. Keep the run server-side there, and make it findable by a group with the same name and as many values as one here',
  'BROAD_MATCHER identifier.requestMatcher':
    'This request has neither a method nor a path, so the stage can block requests that have nothing to do with it',
  'CONTEXT_NOT_PROPAGATED identifier.resolutionPolicy':
    'A run is looked up through its context, and this flow does not pass any. Let the client send the run, or pass context between stages',
  'CONTEXT_NOT_PROPAGATED identifier.indexParams':
    'A run is made findable through its context, and this flow does not pass any. Remove the values, or pass context between stages',
  'INVALID_VALUE contextWhitelist': 'Enter which fields of the context to keep, or keep nothing',
  'INVALID_REPETITION validator.repeatMin': '"At least" is 1 or more',
  'INVALID_STORAGE identifier.indexParams':
    'A run can only be findable when it is kept server-side',
};

export function problemText(issue: ValidationIssue, graph: FlowGraph): string {
  const problem = `${issue.code} ${issue.field ?? ''}`;
  const stage = graph.stages.find((it) => it.stageKey === issue.stageKey);
  const text =
    unfinishedPart(issue, graph) ??
    (stage && (timingText(issue, stage, graph) ?? textInContext(problem, stage, graph))) ??
    TEXTS[problem];
  if (text === undefined && issue.code === 'CONTEXT_NOT_PROPAGATED') {
    return 'This reads the context, which is always empty because this flow does not pass any between stages';
  }
  return text ?? serverText(issue.message);
}

/** What somebody began in a form and did not finish, if that is what the server refuses. */
export function unfinishedPart(issue: ValidationIssue, graph: FlowGraph): string | null {
  const stage = graph.stages.find((it) => it.stageKey === issue.stageKey);
  if (!stage || issue.code !== 'INVALID_EXPRESSION') {
    return null;
  }
  const { requestMatcher, lookupParams, indexParams } = stage.identifier ?? {};
  const { requestValidator, responseValidator } = validatorOf(stage);
  switch (issue.field) {
    case 'identifier.requestMatcher':
      return unfinishedText('requestMatcher', requestMatcher ?? '');
    case 'identifier.lookupParams':
      return unfinishedText('lookupParams', lookupParams ?? '');
    case 'identifier.indexParams':
      return unfinishedText('indexParams', indexParams ?? '');
    case 'validator.requestValidator':
      return unfinishedText('requestValidator', requestValidator ?? '');
    case 'validator.responseValidator':
      return unfinishedText('responseValidator', responseValidator ?? '');
    default:
      return null;
  }
}

/** For problems with the same code and field that mean different things in different stages. */
function textInContext(problem: string, stage: Stage, graph: FlowGraph): string | undefined {
  switch (problem) {
    case 'INVALID_STORAGE ttlMs':
      return isLongerThanRun(stage)
        ? 'Every run ends 30 days after it started, so a stage cannot keep it longer. Remember what is needed for longer in the database of your application'
        : undefined;
    case 'INVALID_RESOLUTION identifier.resolutionPolicy':
      return stage.identifier?.resolutionPolicy === 'INITIALIZE'
        ? 'Only the first stage can start a new run. Choose how this one finds its run'
        : 'This is the first stage, so there is no run to find yet. It has to start a new one';
    case 'INVALID_REPETITION validator.repeatMax':
      return repetitionText(stage, topologyOf(graph).repeats(stage.stageKey));
    default:
      return undefined;
  }
}

function timingText(
  { code, field, message }: ValidationIssue,
  stage: Stage,
  graph: FlowGraph,
): string | undefined {
  if (code !== 'INVALID_TIMING') {
    return undefined;
  }
  if (topologyOf(graph).roleOf(stage.stageKey) === 'start') {
    return 'Time limits count from the previous stage, so the first stage cannot have any';
  }
  const { delayMinMs, delayMaxMs } = validatorOf(stage);
  if (field === 'validator.delayMaxMs' && delayMaxMs !== null) {
    if (delayMaxMs < delayMinMs) {
      return 'The latest time is before the earliest one. Change one of them';
    }
    if (delayMaxMs > LIMITS.runMs) {
      return 'Every run ends 30 days after it started, so the latest time is at most 30 days';
    }
  }
  // There is one problem for each stage before that forgets the run too early.
  const before = stagesBefore(graph, stage.stageKey);
  const source = before.find((it) => message.includes(`"${it.name}"`)) ?? before[0];
  if (!source || source.ttlMs === null) {
    return undefined;
  }
  const kept = `${nameOf(source)} keeps the run for ${formatDuration(source.ttlMs)}`;
  return field === 'validator.delayMinMs'
    ? `${kept}, so it is over before this stage is allowed. Lower the earliest time, or keep the run longer there`
    : `${kept}, so nobody can come later than that. Lower the latest time, or keep the run longer there`;
}

function repetitionText(stage: Stage, repeats: boolean): string {
  if (hasReversedLimits(stage)) {
    return '"At most" is lower than "At least". Change one of them';
  }
  return repeats
    ? 'This stage is connected to itself, but may happen only once. Allow it more often, or do not repeat it'
    : 'This stage may happen more than once, but is not connected to itself. Allow the repeat, or let it happen once';
}

/** "At most" is below "at least". Only a person knows which of the two is wrong. */
export function hasReversedLimits(stage: Stage): boolean {
  const { min, max } = repetitionOf(stage);
  return max !== null && max < min;
}

export function isLongerThanRun(stage: Stage | undefined): boolean {
  return stage !== undefined && stage.ttlMs !== null && stage.ttlMs > LIMITS.runMs;
}
