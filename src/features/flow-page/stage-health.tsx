import type { FlowSetting } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Notice } from '@/components/ui/notice';
import type { HealthMark } from '@/features/flow-graph';
import {
  FIRST_REQUEST_DELAY,
  FIRST_REQUEST_LATER,
  HealthProblems,
  HealthSummaryLine,
  isWaiting,
  monitoredText,
  usesOlderVersion,
  type Health,
  type HealthProblem,
} from '@/features/flows';

/** A problem without a stage is about the whole version, so it concerns every stage of the service. */
function problemsAt(problems: readonly HealthProblem[], stageKey: string, serviceId: number) {
  return problems.filter((it) =>
    it.stageKey === null ? it.service.serviceId === serviceId : it.stageKey === stageKey,
  );
}

/**
 * What the picture of the flow says about each stage. One that works has no mark, and no request can have
 * come to a version that waits.
 */
export function healthMarks(health: Health, waits: boolean): ReadonlyMap<string, HealthMark> {
  return new Map(
    health.stages.flatMap(({ stageKey, serviceId, lastRequestAt }): [string, HealthMark][] => {
      const problems = problemsAt(health.problems, stageKey, serviceId);
      if (problems.length > 0) {
        return [[stageKey, problems.every(usesOlderVersion) ? 'older' : 'broken']];
      }
      if (health.missing.some((it) => it.serviceId === serviceId)) {
        return [[stageKey, 'absent']];
      }
      if (problemsAt(health.monitoring, stageKey, serviceId).length > 0) {
        return [[stageKey, 'monitored']];
      }
      return lastRequestAt === null && !waits ? [[stageKey, 'idle']] : [];
    }),
  );
}

interface StageHealthProps {
  health: Health;
  setting: FlowSetting;
  stageKey: string;
  /** The environment. */
  place: string;
}

/** Whether one stage works where the flow runs, and when it last got a request. */
export function StageHealth({ health, setting, stageKey, place }: StageHealthProps) {
  const waits = isWaiting(setting);
  const activity = health.stages.find((it) => it.stageKey === stageKey);
  if (!activity) {
    return null;
  }
  const problems = problemsAt(health.problems, stageKey, activity.serviceId);
  const monitored = (
    // One line, because every stage of the service says it.
    <div className="mt-1">
      {problemsAt(health.monitoring, stageKey, activity.serviceId).map((it) => (
        <HealthSummaryLine
          key={it.code}
          summary={{ text: monitoredText(it, ` in ${place}`), tone: 'warning' }}
        />
      ))}
    </div>
  );
  if (problems.length > 0) {
    return (
      <>
        <HealthProblems
          problems={problems}
          mode={setting.enforcementMode}
          phase={waits ? 'waits' : 'now'}
          isOneStage
          subject="This stage"
          where={` in ${place}`}
          className="my-2"
        />
        {monitored}
      </>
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
    <>
      {monitored}
      <p className="mt-1 text-xs text-muted">
        {activity.lastRequestAt === null ? (
          `No request yet in ${place}. ${waits ? FIRST_REQUEST_LATER : FIRST_REQUEST_DELAY}`
        ) : (
          <>
            Last request in {place}: <DateTime at={activity.lastRequestAt} />
          </>
        )}
      </p>
    </>
  );
}
