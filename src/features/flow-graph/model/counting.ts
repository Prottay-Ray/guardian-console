import type { FlowGraph } from '@/api/types';
import { topologyOf } from './topology';

/**
 * How often a stage can count within one run. Only server-side storage remembers what already happened,
 * so a stage counts exactly once when the run is there before or after it.
 */
export type Counting = 'start' | 'once' | 'repeatable';

/** Says nothing about a stage while the storage that decides it is not chosen yet. */
export function countingOf(graph: FlowGraph): Map<string, Counting> {
  const topology = topologyOf(graph);
  const storage = new Map(graph.stages.map((it) => [it.stageKey, it.storagePolicy]));
  const counting = new Map<string, Counting>();
  for (const { stageKey, identifier } of graph.stages) {
    const role = topology.roleOf(stageKey);
    const before = topology.predecessorsOf(stageKey).map((key) => storage.get(key) ?? null);
    const after = storage.get(stageKey) ?? null;
    if (role === 'unconnected') {
      continue;
    }
    if (role === 'start' || identifier?.resolutionPolicy === 'INITIALIZE') {
      counting.set(stageKey, 'start');
    } else if (after === 'SERVER' || before.every((it) => it === 'SERVER')) {
      counting.set(stageKey, 'once');
    } else if ((role === 'end' || after !== null) && !before.includes(null)) {
      counting.set(stageKey, 'repeatable');
    }
  }
  return counting;
}
