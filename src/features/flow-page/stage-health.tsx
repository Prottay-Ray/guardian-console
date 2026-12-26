import type { EnforcementMode } from '@/api/types';
import { Notice } from '@/components/ui/notice';
import type { HealthMark } from '@/features/flow-graph';
import { FIRST_REQUEST_DELAY, HealthProblems, type Health } from '@/features/flows';
import { formatDateTime } from '@/lib/format';

/** A problem without a stage is about the whole version, so it concerns every stage of the service. */
function problemsAt({ problems }: Health, stageKey: string, serviceId: number | undefined) {
  return problems.filter((it) =>
    it.stageKey === null ? it.service.serviceId === serviceId : it.stageKey === stageKey,
  );
}

/** What the picture of the flow says about each stage. One that works has no mark. */
export function healthMarks(health: Health): ReadonlyMap<string, HealthMark> {
  return new Map(
    health.stages.flatMap(({ stageKey, serviceId, lastRequestAt }): [string, HealthMark][] => {
      if (problemsAt(health, stageKey, serviceId).length > 0) {
        return [[stageKey, 'broken']];
      }
      if (health.missing.some((it) => it.serviceId === serviceId)) {
        return [[stageKey, 'absent']];
      }
      return lastRequestAt === null ? [[stageKey, 'idle']] : [];
    }),
  );
}

interface StageHealthProps {
  health: Health;
  mode: EnforcementMode;
  stageKey: string;
  /** The environment. */
  place: string;
}

/** Whether one stage works where the flow runs, and when it last got a request. */
export function StageHealth({ health, mode, stageKey, place }: StageHealthProps) {
  const activity = health.stages.find((it) => it.stageKey === stageKey);
  if (!activity) {
    return null;
  }
  const problems = problemsAt(health, stageKey, activity.serviceId);
  if (problems.length > 0) {
    return (
      <HealthProblems
        problems={problems}
        mode={mode}
        isOneStage
        title={`This stage does not work in ${place}`}
        className="my-2"
      />
    );
  }
  const missing = health.missing.find((it) => it.serviceId === activity.serviceId);
  if (missing) {
    return (
      <Notice tone="warning" className="my-2">
        No instance of {missing.serviceName} is connected in {place}, so nothing is checked here.
      </Notice>
    );
  }
  return (
    <p className="mt-1 text-xs text-muted">
      {activity.lastRequestAt === null
        ? `No request yet in ${place}. ${FIRST_REQUEST_DELAY}`
        : `Last request in ${place}: ${formatDateTime(activity.lastRequestAt)}`}
    </p>
  );
}
