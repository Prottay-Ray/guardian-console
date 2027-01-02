import { expect, it } from 'vitest';
import type { Identifier, Stage, Validator } from '@/api/types';
import { validatorOf } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { fieldChanges, onlyMoved } from './stage-changes';

const services = new Map([
  [1, 'booking-service'],
  [2, 'payment-service'],
]);
const found = bookingFlow().stages.find((it) => it.stageKey === KEYS.process);
if (!found) {
  throw new Error('The flow has no such stage');
}
const from = found;

/** What the comparison says about a stage, as "label: from → to". */
function inWords(changedFields: string[], changes: Partial<Stage>) {
  const change = { stageKey: from.stageKey, changedFields, from, to: { ...from, ...changes } };
  return fieldChanges(change, services).map((it) => `${it.label}: ${it.from} → ${it.to}`);
}

const withCheck = (changes: Partial<Validator>) => ({
  validator: { ...validatorOf(from), ...changes },
});
const withRequest = (changes: Partial<Identifier>) => ({
  identifier: { ...from.identifier, ...changes } as Identifier,
});

it('names the service of a stage and not its number', () => {
  expect(inWords(['serviceId'], { serviceId: 2 })).toEqual([
    'Service: booking-service → payment-service',
  ]);
});

it('says where and how long a run is kept', () => {
  expect(
    inWords(['name', 'storagePolicy', 'ttlMs'], {
      name: 'Pay',
      storagePolicy: 'CLIENT',
      ttlMs: 300_000,
    }),
  ).toEqual([
    'Name: Process payment → Pay',
    'Run kept: Server-side → Client-side',
    'Run kept for: 30 min → 5 min',
  ]);
});

it('says that a last stage keeps only that it happened', () => {
  expect(inWords(['storagePolicy', 'ttlMs'], { ttlMs: null })).toEqual([
    'Run kept: Server-side → Only that it happened, so that it counts exactly once',
    'Run kept for: 30 min → Not set',
  ]);
});

it('shows only the settings of a check that differ', () => {
  const changes = withCheck({ delayMinMs: 60_000, delayMaxMs: 300_000, repeatMax: null });
  expect(inWords(['validator'], changes)).toEqual([
    'Earliest: At once → 1 min',
    'Latest: While the run is kept → 5 min',
    'Runs at most: 1 → No limit',
  ]);
});

it('shows an expression as code, also when it is new', () => {
  const to = { ...from, ...withCheck({ requestValidator: 'request.body.amount > 0' }) };
  const change = { stageKey: from.stageKey, changedFields: ['validator'], from, to };
  expect(fieldChanges(change, services)).toEqual([
    { label: 'Request check', from: 'Not set', to: 'request.body.amount > 0', isCode: true },
  ]);
});

it('says how the run of a request is found', () => {
  const changes = withRequest({ resolutionPolicy: 'COOKIE_ONLY', lookupParams: null });
  expect(inWords(['identifier'], changes)).toEqual([
    'Find the run: Found by lookup → Sent by the client',
    'Lookup values: {"booking_user": [request.body.bookingId, request.body.userId]} → Not set',
  ]);
});

it('never hides a change that this console does not know', () => {
  expect(inWords(['retryBudget', 'position'], {})).toEqual(['Retry budget: Changed → Changed']);
});

it('tells a stage that only moved from one that changed', () => {
  const moved = { stageKey: from.stageKey, changedFields: ['position'], from, to: from };
  expect(onlyMoved(moved)).toBe(true);
  expect(onlyMoved({ ...moved, changedFields: ['position', 'name'] })).toBe(false);
});
