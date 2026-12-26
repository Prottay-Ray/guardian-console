import type { FlowGraph, Stage } from '@/api/types';
import { formatDuration } from '@/lib/format';
import { validatorOf } from './stage';

/**
 * When a run may move from one stage to the next. The next stage sets the delays, but a run also
 * expires after the previous stage's TTL, so the shorter of the two limits applies.
 */
export function timeWindowLabel(source: Stage, target: Stage): string | null {
  const { delayMinMs, delayMaxMs } = validatorOf(target);
  const limits = [delayMaxMs, source.ttlMs].filter((limit) => limit !== null);
  const parts: string[] = [];
  if (delayMinMs > 0) {
    parts.push(`after ${formatDuration(delayMinMs)}`);
  }
  if (limits.length > 0) {
    parts.push(`within ${formatDuration(Math.min(...limits))}`);
  }
  return parts.length > 0 ? parts.join(', ') : null;
}

/** The stages that lead to this one from outside, with the time for which they keep its run. */
export function stagesBefore(graph: FlowGraph, stageKey: string): Stage[] {
  const before = new Set(
    graph.connectors.filter((it) => it.toStageKey === stageKey).map((it) => it.fromStageKey),
  );
  return graph.stages.filter((it) => it.stageKey !== stageKey && before.has(it.stageKey));
}

export function repetitionLabel(stage: Stage): string {
  const { repeatMin, repeatMax } = validatorOf(stage);
  if (repeatMax === null) {
    return repeatMin <= 1 ? 'any number of times' : `at least ${repeatMin} times`;
  }
  return repeatMin === repeatMax ? `${repeatMax} times` : `${repeatMin} to ${repeatMax} times`;
}
