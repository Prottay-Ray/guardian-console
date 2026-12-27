import { expect, it } from 'vitest';
import type { Stage, ValidationIssue } from '@/api/types';
import { updateStage, withValidator } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { rawValuesIn } from '@/test/raw-values';
import { problemText, type Severity } from './problem-text';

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
  problem: Pick<ValidationIssue, 'code' | 'field'> & { message?: string },
  flow = bookingFlow(),
  severity: Severity = 'error',
): string {
  return problemText(
    issue({ ...problem, stageKey }),
    updateStage(flow, stageKey, changes),
    severity,
  );
}

it('uses the words of the settings, and otherwise those of the server', () => {
  const graph = bookingFlow();
  expect(problemText(issue({ field: 'ttlMs' }), graph, 'error')).toMatch(
    /^Set how long to keep the run/,
  );
  expect(problemText(issue({ code: 'START_COUNT' }), graph, 'error')).toBe('What the server says');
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

it('says why an earliest time of a few seconds has no effect after a client-side stage', () => {
  const problem = { code: 'INVALID_TIMING', field: 'validator.delayMinMs' } as const;
  const earliest = (stage: Stage) => withValidator(stage, { delayMinMs: 3000 });
  const warning = (flow = bookingFlow(), message = 'What the server says') =>
    textWith(KEYS.initiate, earliest, { ...problem, message }, flow, 'warning');
  expect(warning()).toBe(
    'This earliest time has no effect, because Create booking keeps the run client-side, where Guardian forgives 5 seconds of difference between clocks. Keep the run server-side there, or set a time of more than 5 seconds',
  );

  // Only the client-side ones of several stages before are named.
  const flow = bookingFlow();
  for (const fromStageKey of [KEYS.process, KEYS.verify]) {
    flow.connectors.push({ fromStageKey, toStageKey: KEYS.initiate });
  }
  expect(warning(flow)).toMatch(/because Create booking keeps the run/);
  const both = updateStage(flow, KEYS.verify, (it) => ({ ...it, storagePolicy: 'CLIENT' }));
  expect(warning(both)).toMatch(/because Create booking and Verify payment keep the run/);
  expect(warning(both, 'About "Verify payment"')).toMatch(/because Verify payment keeps the run/);

  // Until the next check, the warning stays after the storage was changed.
  const changed = updateStage(bookingFlow(), KEYS.create, (it) => ({
    ...it,
    storagePolicy: 'SERVER',
  }));
  expect(warning(changed)).toMatch(/because the stage before keeps the run/);
});

it('tells the warning about an earliest time apart from the problem by its severity', () => {
  const problem = { code: 'INVALID_TIMING', field: 'validator.delayMinMs' } as const;
  const flow = updateStage(bookingFlow(), KEYS.create, (it) => ({ ...it, ttlMs: 2000 }));
  const earliest = (stage: Stage) => withValidator(stage, { delayMinMs: 3000 });
  expect(textWith(KEYS.initiate, earliest, problem, flow, 'error')).toMatch(
    /^Create booking keeps the run for 2 s, so it is over before this stage is allowed/,
  );
  expect(textWith(KEYS.initiate, earliest, problem, flow, 'warning')).toMatch(/has no effect/);
});

/** Problems whose own message names fields of the API. A raw value stands for them here. */
const MESSAGES: [ValidationIssue['code'], field: string, message: string][] = [
  ['REQUIRED', 'storagePolicy', 'Use CLIENT to keep the run in a cookie, or SERVER for Redis'],
  ['REQUIRED', 'identifier.resolutionPolicy', 'Use INITIALIZE for the start stage'],
  ['INVALID_RESOLUTION', 'identifier.resolutionPolicy', 'Only the start stage can use INITIALIZE'],
  ['INVALID_RESOLUTION', 'identifier.lookupParams', 'COOKIE_ONLY does not use lookup parameters'],
  ['INVALID_STORAGE', 'storagePolicy', 'Remove the storage policy unless it is SERVER'],
  ['INVALID_STORAGE', 'ttlMs', 'With CLIENT storage, the TTL is at most 24 hours'],
  ['INVALID_STORAGE', 'identifier.indexParams', 'Index parameters require SERVER storage'],
  ['UNRESOLVABLE_LOOKUP', 'identifier.lookupParams', 'That needs SERVER storage'],
  ['CONTEXT_NOT_PROPAGATED', 'identifier.resolutionPolicy', 'Use COOKIE_ONLY'],
];

it.each(MESSAGES)('has its own words for %s of %s', (code, field, message) => {
  const text = problemText(
    { code, field, message, stageKey: KEYS.process },
    bookingFlow(),
    'error',
  );
  expect(rawValuesIn(text)).toEqual([]);
  expect(text).not.toMatch(/cookie|redis/i);
});
