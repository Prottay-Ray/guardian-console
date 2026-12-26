import { ArrowDown, Repeat } from 'lucide-react';
import type { FlowGraph, Stage } from '@/api/types';
import { serviceNameOf } from './canvas/elements';
import { summarizeStage } from './expressions/stage-summary';
import { countingOf } from './model/counting';
import { nameOf } from './model/stage';
import { repetitionLabel, timeWindowLabel } from './model/timing';
import { topologyOf } from './model/topology';
import { RequestLine } from './request-line';
import { countingText } from './run-texts';

const ROLE_TEXT = {
  start: 'Start',
  middle: '',
  end: 'End',
  unconnected: 'On its own',
} as const;

const KEPT_IN = { CLIENT: 'the cookie', SERVER: 'Redis' } as const;

/** What the facts of all stages share, so that a long list works it out only once. */
export function factsOf(graph: FlowGraph, serviceNames: ReadonlyMap<number, string>) {
  return {
    serviceNames,
    topology: topologyOf(graph),
    counting: countingOf(graph),
    byKey: new Map(graph.stages.map((stage) => [stage.stageKey, stage])),
  };
}

interface StageFactsProps {
  stage: Stage;
  facts: ReturnType<typeof factsOf>;
}

/** What the canvas shows of a stage, in words. */
export function StageFacts({ stage, facts }: StageFactsProps) {
  const { topology, counting, byKey, serviceNames } = facts;
  const { stageKey } = stage;
  const repeats = topology.repeats(stageKey);
  const next = topology
    .successorsOf(stageKey)
    .filter((key) => key !== stageKey)
    .flatMap((key) => byKey.get(key) ?? []);
  const counts = counting.get(stageKey);
  const summary = summarizeStage(stage).join(' · ');
  return (
    <>
      <RequestLine matcher={stage.identifier?.requestMatcher ?? null} className="mt-0.5" />
      <div className="mt-0.5 text-xs text-muted">
        {[ROLE_TEXT[topology.roleOf(stageKey)], serviceNameOf({ serviceNames }, stage.serviceId)]
          .filter(Boolean)
          .join(' · ')}
      </div>
      {summary && <div className="mt-0.5 text-xs break-words text-muted">{summary}</div>}
      {counts && counts !== 'start' && (
        <div className="mt-0.5 text-xs text-muted">{countingText(counts, repeats)}</div>
      )}
      {(next.length > 0 || repeats) && (
        <ul className="mt-2 flex flex-col gap-0.5 text-xs [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted">
          {repeats && (
            <li className="flex items-center gap-1.5">
              <Repeat aria-hidden /> Repeats {repetitionLabel(stage)}
            </li>
          )}
          {next.map((target) => {
            const window = timeWindowLabel(stage, target);
            return (
              <li key={target.stageKey} className="flex items-start gap-1.5">
                <ArrowDown aria-hidden />
                <span className="min-w-0 break-words">
                  Then {nameOf(target)}
                  <span className="text-muted">
                    {window && ` ${window}`}
                    {stage.storagePolicy && `, run kept in ${KEPT_IN[stage.storagePolicy]}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
