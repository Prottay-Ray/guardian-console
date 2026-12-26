import type { Stage } from '@/api/types';
import { FailingNote } from '../running/failing-note';
import { Basics } from './stage-sections/basics';
import { CheckSection } from './stage-sections/check-section';
import { KeepSection } from './stage-sections/keep-section';
import { MatchSection } from './stage-sections/match-section';
import { RunSection } from './stage-sections/run-section';

/** The four questions a stage answers, in the order Guardian asks them for every request. */
export function StageInspector({ stage }: { stage: Stage }) {
  return (
    <>
      <Basics stage={stage} />
      <FailingNote stage={stage} />
      <MatchSection stage={stage} />
      <RunSection stage={stage} />
      <CheckSection stage={stage} />
      <KeepSection stage={stage} />
    </>
  );
}
