import { expect, it } from 'vitest';
import type { Stage, ValidationIssue } from '@/api/types';
import { updateStage, withValidator } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { rawValuesIn } from '@/test/raw-values';
import { problemText } from './problem-text';

const issue = (changes: Partial<ValidationIssue>): ValidationIssue => ({
  code: 'REQUIRED',
  field: null,
  message: 'What the server says',
  stageKey: null,
  ...changes,
});

/** What is said about a problem of a stage, after that stage was changed. */
function textWith(
  stageKey: string,
  changes: (stage: Stage) => Stage,
  problem: Pick<ValidationIssue, 'code' | 'field'>,
  flow = bookingFlow(),
): string {
  return problemText(issue({ ...problem, stageKey }), updateStage(flow, stageKey, changes));
}

it('uses the words of the settings, and otherwise those of the server', () => {
  const graph = bookingFlow();
  expect(problemText(issue({ field: 'ttlMs' }), graph)).toMatch(/^Set how long to keep the run/);
  const atStart = issue({ code: 'SERVER_STORAGE_AT_START', field: 'storagePolicy' });
  expect(problemText(atStart, graph)).toMatch(/can fill that store/);
  expect(problemText(issue({ code: 'START_COUNT' }), graph)).toBe('What the server says');
});

it('tells apart what is too long client-side and what is too long for any run', () => {
  const problem = { code: 'INVALID_STORAGE', field: 'ttlMs' } as const;
  const keptFor = (days: number) => (stage: Stage) => ({ ...stage, ttlMs: days * 86_400_000 });
  expect(textWith(KEYS.create, keptFor(2), problem)).toMatch(
    /^Client-side, a run is kept for at most 24 hours/,
  );
  expect(textWith(KEYS.create, keptFor(31), problem)).toMatch(/^Every run ends 30 days/);
});

it('says which of the settings for a repeat do not fit together', () => {
  const problem = { code: 'INVALID_REPETITION', field: 'validator.repeatMax' } as const;
  const between = (repeatMin: number, repeatMax: number) => (stage: Stage) =>
    withValidator(stage, { repeatMin, repeatMax });
  expect(textWith(KEYS.verify, between(3, 2), problem)).toMatch(/^"At most" is lower/);
  expect(textWith(KEYS.verify, between(1, 2), problem)).toMatch(/is not connected to itself/);
  const loop = { fromStageKey: KEYS.verify, toStageKey: KEYS.verify };
  const flow = bookingFlow();
  const repeating = { ...flow, connectors: [...flow.connectors, loop] };
  expect(textWith(KEYS.verify, between(1, 1), problem, repeating)).toMatch(
    /is connected to itself, but/,
  );
});

it('says why a stage cannot have its time limits', () => {
  const between = (delayMinMs: number, delayMaxMs: number) => (stage: Stage) =>
    withValidator(stage, { delayMinMs, delayMaxMs });
  const code = 'INVALID_TIMING';
  const earliest = { code, field: 'validator.delayMinMs' } as const;
  const latest = { code, field: 'validator.delayMaxMs' } as const;
  expect(textWith(KEYS.create, between(5, 9), earliest)).toMatch(/the first stage cannot have any/);
  expect(textWith(KEYS.verify, between(9, 5), latest)).toMatch(/^The latest time is before/);
  const hour = 3_600_000;
  expect(textWith(KEYS.verify, between(hour, 2 * hour), earliest)).toMatch(
    /^Process payment keeps the run for 30 min, so it is over before this stage is allowed/,
  );
  expect(textWith(KEYS.verify, between(0, hour), latest)).toMatch(
    /^Process payment keeps the run for 30 min, so nobody can come later/,
  );
  expect(textWith(KEYS.verify, between(0, 31 * 24 * hour), latest)).toMatch(/at most 30 days$/);
});

/** What guardian-server says about the storage and the lookup of a stage, with the values of the API. */
const MESSAGES: [ValidationIssue['code'], field: string, message: string][] = [
  ['REQUIRED', 'storagePolicy', 'Use CLIENT to keep the run in a cookie, or SERVER for Redis'],
  ['REQUIRED', 'identifier.resolutionPolicy', 'Use INITIALIZE for the start stage'],
  ['INVALID_RESOLUTION', 'identifier.resolutionPolicy', 'Only the start stage can use INITIALIZE'],
  ['INVALID_RESOLUTION', 'identifier.lookupParams', 'COOKIE_ONLY does not use lookup parameters'],
  ['INVALID_STORAGE', 'storagePolicy', 'Remove the storage policy unless it is SERVER'],
  ['INVALID_STORAGE', 'ttlMs', 'With CLIENT storage, the TTL is at most 24 hours'],
  ['INVALID_STORAGE', 'identifier.indexParams', 'Index parameters require SERVER storage'],
  ['INEXACT_REPETITION', 'validator.repeatMax', 'With CLIENT storage, by an older cookie'],
  ['INEXACT_BRANCH', 'storagePolicy', 'With CLIENT storage, by an older cookie'],
  ['COOKIE_AFTER_LOOKUP', 'storagePolicy', 'Use SERVER, or COOKIE_ONLY to find the run'],
  ['SERVER_STORAGE_AT_START', 'storagePolicy', 'With SERVER storage, many requests can fill Redis'],
  ['UNRESOLVABLE_LOOKUP', 'identifier.lookupParams', 'That needs SERVER storage'],
  ['CONTEXT_NOT_PROPAGATED', 'identifier.resolutionPolicy', 'Use COOKIE_ONLY'],
];

it.each(MESSAGES)('has its own words for %s of %s', (code, field, message) => {
  const text = problemText({ code, field, message, stageKey: KEYS.process }, bookingFlow());
  expect(rawValuesIn(text)).toEqual([]);
  expect(text).not.toMatch(/cookie|redis/i);
});
