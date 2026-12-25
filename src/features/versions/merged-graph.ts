import type { FlowGraph, VersionDiff } from '@/api/types';
import { connectorId, countingOf, nameOf, type ChangeMark } from '@/features/flow-graph';
import { onlyMoved } from './stage-changes';

/** The newer graph with the removed parts added back, so one canvas can show every change. */
export function mergedGraph(to: FlowGraph, diff: VersionDiff): FlowGraph {
  return {
    ...to,
    stages: [...to.stages, ...diff.removedStages],
    connectors: [...to.connectors, ...diff.removedConnectors],
  };
}

export function changeMarks(diff: VersionDiff): Map<string, ChangeMark> {
  const marks = new Map<string, ChangeMark>();
  diff.addedStages.forEach((stage) => marks.set(stage.stageKey, 'added'));
  diff.removedStages.forEach((stage) => marks.set(stage.stageKey, 'removed'));
  diff.changedStages
    .filter((change) => !onlyMoved(change))
    .forEach((change) => marks.set(change.stageKey, 'changed'));
  diff.addedConnectors.forEach((it) => marks.set(connectorId(it), 'added'));
  diff.removedConnectors.forEach((it) => marks.set(connectorId(it), 'removed'));
  return marks;
}

/** The older graph, which the server does not send together with the differences. */
function olderGraph(to: FlowGraph, diff: VersionDiff): FlowGraph {
  const added = new Set(diff.addedStages.map((it) => it.stageKey));
  const addedConnectors = new Set(diff.addedConnectors.map(connectorId));
  const before = new Map(diff.changedStages.map((it) => [it.stageKey, it.from]));
  return {
    ...to,
    stages: [
      ...to.stages
        .filter((it) => !added.has(it.stageKey))
        .map((it) => before.get(it.stageKey) ?? it),
      ...diff.removedStages,
    ],
    connectors: [
      ...to.connectors.filter((it) => !addedConnectors.has(connectorId(it))),
      ...diff.removedConnectors,
    ],
  };
}

export interface CountingChanges {
  nowOnce: string[];
  noLongerOnce: string[];
}

/**
 * Names the stages of both versions that began or stopped to count exactly once. The change itself
 * can be at the stage before them, so the changed fields alone would not show it.
 */
export function countingChanges(to: FlowGraph, diff: VersionDiff): CountingChanges {
  const older = countingOf(olderGraph(to, diff));
  const newer = countingOf(to);
  const named = (from: string, into: string) =>
    to.stages
      .filter((it) => older.get(it.stageKey) === from && newer.get(it.stageKey) === into)
      .map(nameOf);
  return { nowOnce: named('repeatable', 'once'), noLongerOnce: named('once', 'repeatable') };
}
