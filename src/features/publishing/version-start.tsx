import { Link } from '@tanstack/react-router';
import type { Environment, Flow, FlowSetting, SettingRollout } from '@/api/types';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { MODE_LABELS } from '@/features/flows';
import { formatDateTime } from '@/lib/format';
import { textFor } from '@/lib/known';
import { StartActions } from './start-actions';
import {
  isUnusable,
  lostText,
  meanwhileText,
  missingText,
  obstacleOf,
  waitingHeadline,
  type Obstacle,
} from './start-texts';
import { isAsExpected, switchHeadline, switchText } from './switch-texts';
import { useSwitch } from './use-switch';

/** Somebody has just published it here, or changed something about it. */
export interface JustPublished {
  at: number;
  isNewVersion: boolean;
}

interface VersionStartProps {
  flow: Flow;
  setting: FlowSetting;
  environment: Environment;
  /** Then it is news even when the version never had to wait. */
  published?: JustPublished;
  onCancelled?: () => void;
  className?: string;
}

/**
 * Whether a version waits, for whom and what applies meanwhile, and then whether the instances use it.
 * Whoever watched it wait reads here when all of them do. Later the state of the setting says that.
 */
export function VersionStart(props: VersionStartProps) {
  const { flow, setting, environment, published, onCancelled, className } = props;
  const { readiness, isOutdated, found, waits, isSeen, sawItWait, isSlow } = useSwitch(
    flow.id,
    setting,
    published?.at,
  );
  if (!waits && !(setting.enabled && (isSeen || published))) {
    return null;
  }
  const obstacle = obstacleOf(setting, readiness, isOutdated);
  const isNewVersion = published?.isNewVersion ?? true;
  const lost = readiness && lostText(readiness, setting.version);
  const tone = waits
    ? obstacle !== 'unusable' && !setting.start.late
      ? 'waiting'
      : 'warning'
    : found.step === 'done'
      ? 'success'
      : isAsExpected(found, isSlow)
        ? 'waiting'
        : 'warning';
  return (
    // The same notice from the beginning to the end, so that a screen reader reads each change of its headline.
    <Notice tone={tone} className={className}>
      <p role="status" className="font-medium">
        <Link
          to="/flows/$flowId/versions/$versionId"
          params={{ flowId: flow.id, versionId: setting.versionId }}
          className={textLink({ variant: 'title' })}
        >
          Version {setting.version}
        </Link>{' '}
        {waits
          ? waitingHeadline(setting, readiness, obstacle)
          : switchHeadline(found, isNewVersion)}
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
        <p>
          {switchText(setting, found, {
            isNewVersion,
            startedAtOnce: published !== undefined && !sawItWait,
            isSlow,
          })}
        </p>
      )}
      {lost && <p className="mt-1.5 text-xs text-muted">{lost}</p>}
    </Notice>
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
