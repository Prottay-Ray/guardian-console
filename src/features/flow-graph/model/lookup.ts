import type { FlowGraph, Stage } from '@/api/types';
import { parseGroups, type ValueGroup } from '../expressions/groups';
import { nameOf } from './stage';
import { topologyOf } from './topology';

/** An index group that an earlier stage sets, and which a lookup can therefore use. */
export interface OfferedGroup {
  stageName: string;
  group: ValueGroup;
}

export interface LookupSources {
  offered: OfferedGroup[];
  /** Preceding stages whose runs a lookup cannot find. */
  withoutIndex: Stage[];
}

/** This only helps people fill in the form. Whether a lookup is valid is decided by the server. */
export function lookupSources(graph: FlowGraph, stageKey: string): LookupSources {
  const keys = new Set(topologyOf(graph).predecessorsOf(stageKey));
  const sources = graph.stages.filter((stage) => keys.has(stage.stageKey));
  const offered: OfferedGroup[] = [];
  const withoutIndex: Stage[] = [];
  for (const stage of sources) {
    const index = stage.identifier?.indexParams;
    if (stage.contextStoragePolicy !== 'SERVER' || !index) {
      withoutIndex.push(stage);
      continue;
    }
    for (const group of parseGroups(index) ?? []) {
      offered.push({ stageName: nameOf(stage), group });
    }
  }
  return { offered, withoutIndex };
}

/** The server pairs groups by name and number of values. */
export function matchingStages(group: ValueGroup, offered: readonly OfferedGroup[]): string[] {
  const names = offered
    .filter((it) => it.group.name === group.name && it.group.values.length === group.values.length)
    .map((it) => it.stageName);
  return [...new Set(names)];
}
