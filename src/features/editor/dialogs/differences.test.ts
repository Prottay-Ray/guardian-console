import { expect, it } from 'vitest';
import { removeStages, updateStage } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { differences } from './differences';

it('names changed, added and missing stages, but not moved ones', () => {
  const base = bookingFlow();
  const moved = updateStage(base, KEYS.process, (stage) => ({ ...stage, positionX: 500 }));
  const mine = removeStages(
    updateStage(moved, KEYS.create, (stage) => ({ ...stage, name: 'Mine' })),
    [KEYS.verify],
  );
  const theirs = removeStages(base, [KEYS.complete]);
  expect(differences(mine, theirs)).toEqual({
    changed: ['Mine'],
    onlyMine: ['Complete booking'],
    onlyTheirs: ['Verify payment'],
  });
});
