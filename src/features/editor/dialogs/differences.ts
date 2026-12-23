import type { FlowGraph, Stage } from '@/api/types';
import { nameOf } from '@/features/flow-graph';

export interface Differences {
  changed: string[];
  onlyMine: string[];
  onlyTheirs: string[];
}

/** Names the stages that differ, so a person can tell which copy to keep. */
export function differences(mine: FlowGraph, theirs: FlowGraph): Differences {
  const theirStages = new Map(theirs.stages.map((stage) => [stage.stageKey, stage]));
  const myKeys = new Set(mine.stages.map((stage) => stage.stageKey));
  const isChanged = (stage: Stage) => {
    const other = theirStages.get(stage.stageKey);
    return other !== undefined && contentOf(stage) !== contentOf(other);
  };
  return {
    changed: mine.stages.filter(isChanged).map(nameOf),
    onlyMine: mine.stages.filter((stage) => !theirStages.has(stage.stageKey)).map(nameOf),
    onlyTheirs: theirs.stages.filter((stage) => !myKeys.has(stage.stageKey)).map(nameOf),
  };
}

/** Everything except the position, in a fixed order. */
function contentOf(stage: Stage): string {
  const content = { ...stage, positionX: 0, positionY: 0 };
  return JSON.stringify(content, (_, value: unknown) =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value,
  );
}
