import { expect, it } from 'vitest';
import { createStage } from '../model/edits';
import { withIdentifier, withValidator } from '../model/stage';
import { bookingFlow } from '@/test/booking-flow';
import { parseGroups } from './groups';
import { writeMatcher } from './matcher';
import { changingParts, comparedAsText, shownOperand, uncheckedParts } from './path-parts';
import { isOperand, parseComparisons, writeComparisons } from './rules';

const stageAt = (path: string, check: string | null = null, lookup: string | null = null) => {
  const requestMatcher = writeMatcher({ method: 'POST', path, conditions: [] });
  const stage = createStage({ serviceId: 1, name: 'Pay', position: { x: 0, y: 0 } });
  const identified = withIdentifier(bookingFlow(), stage, { requestMatcher, lookupParams: lookup });
  return withValidator(identified, { requestValidator: check });
};

it('names each changing part by its place, and leaves out what is only a part of a part', () => {
  expect(changingParts(stageAt('/trips/{}/seats/{id}/pay'))).toEqual([
    { operand: 'request.segments[1]', upTo: '/trips/{}' },
    { operand: 'request.segments[3]', upTo: '/trips/{}/seats/{}' },
  ]);
  expect(changingParts(stageAt('/trip-{}'))).toEqual([]);
});

it('knows which parts neither a check nor a lookup reads', () => {
  const path = '/trips/{}/seats/{}';
  const check = 'request.segments[1] == string(context.tripId)';
  expect(uncheckedParts(stageAt(path, check)).map((it) => it.upTo)).toEqual(['/trips/{}/seats/{}']);
  expect(uncheckedParts(stageAt(path, check, '{"seat": [request.segments[3]]}'))).toEqual([]);
  expect(uncheckedParts(stageAt(path, 'request.path == context.path'))).toEqual([]);
});

it('compares a part of the path with a value as a text, and shows only the value', () => {
  const typed = { left: 'request.segments[1]', operator: '==', right: 'context.tripId' } as const;
  const written = comparedAsText(typed);
  const source = 'request.segments[1] == string(context.tripId)';
  expect(writeComparisons([written])).toBe(source);
  expect(parseComparisons(source)).toEqual([written]);
  expect(shownOperand(written, 'right')).toBe('context.tripId');
  expect(comparedAsText(written)).toEqual(written);
  // Half of a name stays as it is typed.
  expect(comparedAsText({ ...typed, right: 'context.' }).right).toBe('context.');
  expect(comparedAsText({ ...typed, right: '"7"' }).right).toBe('"7"');
  expect(comparedAsText({ ...typed, left: 'request.body.id' }).right).toBe('context.tripId');
});

it('lets a run be findable by the text of a number', () => {
  const source = '{"trip": [string(context.tripId)]}';
  expect(parseGroups(source)).toEqual([{ name: 'trip', values: ['string(context.tripId)'] }]);
  expect(isOperand('string(7)')).toBe(false);
});
