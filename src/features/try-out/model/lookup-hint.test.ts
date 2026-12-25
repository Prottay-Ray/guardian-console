import { expect, it } from 'vitest';
import type { TryLookup } from '@/api/types';
import { lookupHint } from './lookup-hint';

type Group = TryLookup['runs'][number]['values']['groups'][number];

function noRun(wanted: Group, offered: Group): TryLookup {
  const values = (group: Group) => ({ groups: [group], problem: null, reads: [] });
  return {
    result: 'NO_RUN',
    searches: [{ stageKey: 'b', values: values(wanted) }],
    runs: [{ stageKey: 'a', ofBrowser: true, found: false, values: values(offered) }],
  };
}

it.each([
  ['payment', [5], 'payment', ['5'], /the number 5, and in the run the text "5"/],
  ['payment', [5], 'order', [5], /looks for “payment”, and the runs have “order”/],
  ['payment', [5], 'payment', [5, 6], /same number of values/],
])('says why %s %j is not %s %j', (name, values, otherName, otherValues, text) => {
  const lookup = noRun({ name, values }, { name: otherName, values: otherValues });
  expect(lookupHint(lookup)).toMatch(text);
});

it('says nothing about values that are simply others', () => {
  const lookup = noRun({ name: 'payment', values: ['a'] }, { name: 'payment', values: ['b'] });
  expect(lookupHint(lookup)).toBeNull();
});
