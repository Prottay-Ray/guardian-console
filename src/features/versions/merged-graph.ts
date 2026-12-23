import type { FlowGraph, VersionDiff } from '@/api/types';
import { connectorId, type ChangeMark } from '@/features/flow-graph';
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
