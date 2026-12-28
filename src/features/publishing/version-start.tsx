import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import type { Environment, Flow, FlowSetting, SettingRollout } from '@/api/types';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { isWaiting, MODE_LABELS, useHealth } from '@/features/flows';
import { formatDateTime, formatTime } from '@/lib/format';
import { textFor } from '@/lib/known';
import { StartActions } from './start-actions';
import {
  countsOf,
  isUnusable,
  lostText,
  meanwhileText,
  missingText,
  obstacleOf,
  waitingHeadline,
  type Obstacle,
} from './start-texts';

interface VersionStartProps {
  flow: Flow;
  setting: FlowSetting;
  environment: Environment;
  /** Right after publishing, a version that has started is news even when it never had to wait. */
  isJustPublished?: boolean;
  onCancelled?: () => void;
  className?: string;
}

/**
 * Whether a version waits, for whom and what applies meanwhile. Whoever watched it wait also reads here that
 * it has started. Later the state of the setting says that.
 */
export function VersionStart(props: VersionStartProps) {
  const { flow, setting, environment, isJustPublished = false, onCancelled, className } = props;
  const { readiness, isOutdated } = useHealth({ flowId: flow.id, setting });
  const { waitingSince, startedAt } = setting.start;
  const waits = isWaiting(setting);
  const [watched, setWatched] = useState<string | null>(null);
  if (waits && watched !== waitingSince) {
    setWatched(waitingSince);
  }
  const sawItWait = watched === waitingSince;
  const hasStarted = setting.enabled && startedAt !== null && (sawItWait || isJustPublished);
  if (!waits && !hasStarted) {
    return null;
  }
  const obstacle = obstacleOf(setting, readiness, isOutdated);
  const isCalm = obstacle !== 'unusable' && !setting.start.late;
  const lost = readiness && lostText(readiness, setting.version);
  return (
    // The same notice in both states, so that a screen reader reads the change of its headline.
    <Notice tone={!waits ? 'success' : isCalm ? 'waiting' : 'warning'} className={className}>
      <p role="status" className="font-medium">
        <Link
          to="/flows/$flowId/versions/$versionId"
          params={{ flowId: flow.id, versionId: setting.versionId }}
          className={textLink({ variant: 'title' })}
        >
          Version {setting.version}
        </Link>{' '}
        {startedAt !== null && !waits
          ? `started at ${formatTime(startedAt)}`
          : waitingHeadline(setting, readiness, obstacle)}
      </p>
      {waits ? (
        <Waiting
          flow={flow}
          setting={setting}
          environment={environment}
          readiness={readiness}
          obstacle={obstacle}
          onCancelled={onCancelled}
        />
      ) : (
        <Started setting={setting} readiness={readiness} sawItWait={sawItWait} />
      )}
      {lost && <p className="mt-1.5 text-xs text-muted">{lost}</p>}
    </Notice>
  );
}

interface StartedProps {
  setting: FlowSetting;
  readiness: SettingRollout | undefined;
  sawItWait: boolean;
}

function Started({ setting, readiness, sawItWait }: StartedProps) {
  const nobodyIsThere = readiness?.instancesKnown && countsOf(readiness.services).total === 0;
  return (
    <p>
      {!sawItWait &&
        (nobodyIsThere
          ? 'No instance is connected, so there was nobody to wait for. '
          : 'It did not have to wait, because all connected instances had it already. ')}
      New runs use it in {textFor(MODE_LABELS, setting.enforcementMode)}.
      {!nobodyIsThere && ' Runs that started before stay on their version.'}
    </p>
  );
}

interface WaitingProps {
  flow: Flow;
  setting: FlowSetting;
  environment: Environment;
  readiness: SettingRollout | undefined;
  obstacle: Obstacle;
  onCancelled: (() => void) | undefined;
}

function Waiting(props: WaitingProps) {
  const { flow, setting, environment, readiness, obstacle, onCancelled } = props;
  const { late, waitingSince } = setting.start;
  const mode = textFor(MODE_LABELS, setting.enforcementMode);
  // Numbers would be wrong while nobody knows all instances.
  const isKnown = readiness?.instancesKnown && obstacle !== 'unreachable';
  return (
    <>
      {obstacle === 'listening' && (
        <p>
          Guardian was away for a moment. It listens for up to 90 seconds, so that it misses no
          instance.
        </p>
      )}
      {obstacle === 'unreachable' && (
        <p>
          Guardian does not answer right now, so nobody can see how many are ready. This page tries
          again by itself.
        </p>
      )}
      <p>
        It starts by itself in {mode} as soon as all instances are ready
        {obstacle === 'none' && ', usually within 30 seconds'}. {meanwhileText(setting)}
      </p>
      {late && <p className="text-xs text-muted">Waits since {formatDateTime(waitingSince)}</p>}
      {isKnown && <WhoIsMissing readiness={readiness} isLate={late} />}
      {obstacle !== 'unreachable' && (late || obstacle === 'unusable') && (
        <StartActions
          flow={flow}
          setting={setting}
          environment={environment}
          restores={readiness?.cancelRestores}
          onCancelled={onCancelled}
        />
      )}
    </>
  );
}

/** Reasons only once they matter. Until then, a flow with several services shows who is still missing. */
function WhoIsMissing({ readiness, isLate }: { readiness: SettingRollout; isLate: boolean }) {
  const { services } = readiness;
  const reasons = services.flatMap((service) =>
    service.missing
      .filter((it) => isLate || isUnusable(it))
      .map((missing) => ({ service, missing })),
  );
  if (reasons.length === 0) {
    const waitingFor = services.filter((it) => it.readyInstances < it.connectedInstances);
    return (
      services.length > 1 &&
      waitingFor.length > 0 && (
        <p className="mt-1 text-xs text-muted">
          Not all ready yet:{' '}
          {waitingFor
            .map(
              (it) => `${it.serviceName} (${it.readyInstances} of ${it.connectedInstances} ready)`,
            )
            .join(', ')}
        </p>
      )
    );
  }
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {reasons.map(({ service, missing }) => {
        const { what, toDo } = missingText(missing, service.serviceName);
        return (
          <li key={`${service.serviceId} ${missing.reason}`}>
            <Link
              to="/services/$serviceId"
              params={{ serviceId: service.serviceId }}
              className={textLink({ variant: 'title' })}
            >
              {service.serviceName}
            </Link>{' '}
            <span className="text-xs text-muted">
              {missing.instances} of {service.connectedInstances}{' '}
              {service.connectedInstances === 1 ? 'instance' : 'instances'} not ready
            </span>
            <p>
              {what} <span className="font-medium">{toDo}</span>
            </p>
            {missing.instanceIds.length > 0 && (
              <p className="font-mono text-xs break-all text-muted">
                {missing.instanceIds.join(', ')}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
