import type { Stage } from '@/api/types';
import { Basics } from './stage-sections/basics';
import { CheckSection } from './stage-sections/check-section';
import { ContextSection } from './stage-sections/context-section';
import { MatchSection } from './stage-sections/match-section';
import { RunSection } from './stage-sections/run-section';

/** The four questions a stage answers, in the order Guardian asks them for every request. */
export function StageInspector({ stage }: { stage: Stage }) {
  return (
    <>
      <Basics stage={stage} />
      <MatchSection stage={stage} />
      <RunSection stage={stage} />
      <CheckSection stage={stage} />
      <ContextSection stage={stage} />
    </>
  );
}
