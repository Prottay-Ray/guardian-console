import type { Stage } from '@/api/types';
import { audienceText, HealthProblems, isWaiting } from '@/features/flows';
import { stillFails, useFailingStages } from './use-failing-stages';

/** A hint, not a problem of the draft: it does not keep anybody from finalizing. */
export function FailingNote({ stage }: { stage: Stage }) {
  return useFailingStages()
    .filter((it) => stillFails(stage, it))
    .map(({ setting, environment, problems }) => {
      const target = setting.audienceIds.length > 0 ? ` for ${audienceText(setting)}` : '';
      return (
        <HealthProblems
          key={setting.id}
          tone="warning"
          isOneStage
          problems={problems}
          mode={setting.enforcementMode}
          phase={isWaiting(setting) ? 'waits' : 'now'}
          subject="This stage"
          where={` in ${environment.name}${target}, where version ${setting.version} ${isWaiting(setting) ? 'waits' : 'runs'}`}
          className="mx-4 mb-4"
        />
      );
    });
}
