import type { FlowGraph, Stage } from '@/api/types';

/** Derived from the connectors, with the same definitions as the server's FlowTopology. */
export type StageRole = 'start' | 'middle' | 'end' | 'unconnected';

export interface Topology {
  roleOf: (stageKey: string) => StageRole;
  successorsOf: (stageKey: string) => readonly string[];
  predecessorsOf: (stageKey: string) => readonly string[];
  repeats: (stageKey: string) => boolean;
}

const NONE: readonly string[] = [];

export function topologyOf(graph: FlowGraph): Topology {
  const successors = new Map<string, string[]>();
  const predecessors = new Map<string, string[]>();
  for (const { fromStageKey, toStageKey } of graph.connectors) {
    append(successors, fromStageKey, toStageKey);
    append(predecessors, toStageKey, fromStageKey);
  }
  const successorsOf = (key: string) => successors.get(key) ?? NONE;
  const predecessorsOf = (key: string) => predecessors.get(key) ?? NONE;
  return {
    successorsOf,
    predecessorsOf,
    repeats: (key) => successorsOf(key).includes(key),
    roleOf: (key) => {
      const hasNext = successorsOf(key).length > 0;
      const hasPrevious = predecessorsOf(key).length > 0;
      if (hasNext) {
        return hasPrevious ? 'middle' : 'start';
      }
      return hasPrevious ? 'end' : 'unconnected';
    },
  };
}

/** Stages in reading order: from the start along the connectors, then everything unreachable. */
export function stagesInOrder(graph: FlowGraph): Stage[] {
  const topology = topologyOf(graph);
  const byKey = new Map(graph.stages.map((stage) => [stage.stageKey, stage]));
  const seen = new Set<string>();
  const ordered: Stage[] = [];
  const visit = (first: string) => {
    const queue = [first];
    for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
      const stage = byKey.get(key);
      if (stage && !seen.has(key)) {
        seen.add(key);
        ordered.push(stage);
        queue.push(...topology.successorsOf(key));
      }
    }
  };
  const starts = graph.stages.filter((stage) => topology.roleOf(stage.stageKey) === 'start');
  [...starts, ...graph.stages].forEach((stage) => visit(stage.stageKey));
  return ordered;
}

function append(map: Map<string, string[]>, key: string, value: string): void {
  const values = map.get(key);
  if (values) {
    values.push(value);
  } else {
    map.set(key, [value]);
  }
}
