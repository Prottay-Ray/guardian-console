import { expect, it } from 'vitest';
import type { FlowGraph, Stage, VersionDiff } from '@/api/types';
import { connect, disconnect, updateStage } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { countingChanges } from './merged-graph';

const older = updateStage(bookingFlow(), KEYS.verify, (it) => ({ ...it, storagePolicy: 'CLIENT' }));

function stageIn(graph: FlowGraph, stageKey: string): Stage {
  const stage = graph.stages.find((it) => it.stageKey === stageKey);
  if (!stage) {
    throw new Error('The flow has no such stage');
  }
  return stage;
}

function diffOf(changes: Partial<VersionDiff>): VersionDiff {
  return {
    changedSettings: [],
    addedStages: [],
    removedStages: [],
    changedStages: [],
    addedConnectors: [],
    removedConnectors: [],
    ...changes,
  };
}

it('names a stage that counts differently because of the one before it', () => {
  const newer = updateStage(older, KEYS.verify, (it) => ({
    ...it,
    storagePolicy: 'SERVER',
  }));
  const changedStages = [
    {
      stageKey: KEYS.verify,
      changedFields: ['storagePolicy'],
      from: stageIn(older, KEYS.verify),
      to: stageIn(newer, KEYS.verify),
    },
  ];
  expect(countingChanges(newer, diffOf({ changedStages }))).toEqual({
    nowOnce: ['Complete booking'],
    noLongerOnce: [],
  });
});

it('notices a new way into a stage', () => {
  const link = { fromStageKey: KEYS.create, toStageKey: KEYS.verify };
  const newer = connect(older, KEYS.create, KEYS.verify);
  expect(countingChanges(newer, diffOf({ addedConnectors: [link] })).noLongerOnce).toEqual([
    'Verify payment',
  ]);
  const without = disconnect(newer, link);
  expect(countingChanges(without, diffOf({ removedConnectors: [link] })).nowOnce).toEqual([
    'Verify payment',
  ]);
});
