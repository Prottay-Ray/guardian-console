import type { Stage, ValidationIssue } from '@/api/types';
import { LIMITS } from '@/features/flow-graph';

/**
 * What the server says in the names of its fields, in the words of the settings. Everything else is
 * shown as the server says it, because it knows details such as the names of other stages.
 */
const TEXTS: Record<string, string> = {
  'REQUIRED name': 'Give this stage a name',
  'REQUIRED serviceId': 'Choose the service that receives this request',
  'REQUIRED identifier': 'Say which request this stage is, with its method and path',
  'REQUIRED identifier.requestMatcher': 'Say which request this stage is, with its method and path',
  'REQUIRED identifier.resolutionPolicy': 'Choose how this request finds its run',
  'REQUIRED identifier.lookupParams': 'Add the values that find the run',
  'REQUIRED storagePolicy': 'Choose where to keep the run: Browser cookie or Redis',
  'REQUIRED ttlMs': 'Set how long to keep the run for the next stage',
  'INVALID_STORAGE storagePolicy': 'The run ends at this stage, so it cannot have storage settings',
  'INVALID_STORAGE ttlMs':
    'A cookie can keep the run for at most 24 hours. Shorten the time, or keep the run in Redis',
  'INEXACT_REPETITION validator.repeatMax':
    'This stage can be repeated more often than its limit, by sending an older cookie again. Keep the run in Redis to count exactly',
  'INEXACT_BRANCH storagePolicy':
    'An older cookie can take more than one of the next stages. Keep the run in Redis, so that only one of them counts',
  'COOKIE_AFTER_LOOKUP storagePolicy':
    'This stage finds its run by lookup, so the run is in Redis already. In a cookie it would no longer count exactly once from here on, and is lost when the answer does not arrive. Keep the run in Redis',
  'BROAD_MATCHER identifier.requestMatcher':
    'This request has neither a method nor a path, so the stage can block requests that have nothing to do with it',
  'CONTEXT_NOT_PROPAGATED identifier.resolutionPolicy':
    'A run is looked up through its context, and this flow does not pass any. Find the run from the cookie, or pass context between stages',
  'CONTEXT_NOT_PROPAGATED identifier.indexParams':
    'A run is made findable through its context, and this flow does not pass any. Remove the values, or pass context between stages',
  'INVALID_STORAGE identifier.indexParams': 'A run can only be findable when it is kept in Redis',
};

/** The stage tells apart what has the same code and field. */
export function problemText({ code, field, message }: ValidationIssue, stage?: Stage): string {
  if (code === 'INVALID_STORAGE' && field === 'ttlMs' && isLongerThanRun(stage)) {
    return 'Every run ends 30 days after it started, so a stage cannot keep it longer. Remember what is needed for longer in the database of your application';
  }
  if (code === 'CONTEXT_NOT_PROPAGATED' && !TEXTS[`${code} ${field ?? ''}`]) {
    return 'This reads the context, which is always empty because this flow does not pass any between stages';
  }
  return TEXTS[`${code} ${field ?? ''}`] ?? message;
}

export function isLongerThanRun(stage: Stage | undefined): boolean {
  return stage !== undefined && stage.ttlMs !== null && stage.ttlMs > LIMITS.runMs;
}
