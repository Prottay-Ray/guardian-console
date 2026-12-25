import type { ValidationIssue } from '@/api/types';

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
  'REQUIRED contextStoragePolicy': 'Choose where to keep the context: Browser cookie or Redis',
  'REQUIRED ttlMs': 'Set how long to keep the context for the next stage',
  'INVALID_STORAGE contextStoragePolicy':
    'The run ends at this stage, so it cannot have storage settings',
  'INVALID_STORAGE identifier.indexParams':
    'A run can only be findable when its context is kept in Redis',
};

export function problemText({ code, field, message }: ValidationIssue): string {
  return TEXTS[`${code} ${field ?? ''}`] ?? message;
}
