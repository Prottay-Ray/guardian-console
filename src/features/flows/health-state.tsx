import { Link } from '@tanstack/react-router';
import {
  CircleCheck,
  CircleDashed,
  CircleHelp,
  Hourglass,
  MessageCircleQuestion,
  TriangleAlert,
} from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import type { FlowSetting, ServiceRollout, SettingRollout } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { textLink } from '@/components/ui/text-link';
import { cn } from '@/lib/cn';
import { FIRST_REQUEST_DELAY, names, theStages, stagesWithoutRequest, type Health } from './health';
import type { HealthSummary } from './health-summary';
import { isWaiting } from './settings';
import { useHealth, type HealthRequest } from './use-health';

/**
 * Whether a setting does what it promises: since when, how far it has arrived, which service is not there,
 * and where no request came yet. Problems are in `HealthProblems`, because they need more room. So is who a
 * version waits for, which `VersionStart` of the feature `publishing` says.
 */
export function HealthState({
  hidesArrival = false,
  isArchived = false,
  ...props
}: HealthRequest & {
  /** Then its services get nothing new, and nothing starts. */
  isArchived?: boolean;
  /** Where `VersionStart` says it already. */
  hidesArrival?: boolean;
}) {
  const { setting } = props;
  const { health, readiness, hasFailed } = useHealth(props);
  if (!setting.enabled && setting.start.state === 'WAITING') {
    return (
      <Line icon={<Hourglass aria-hidden />}>
        Version {setting.version} has not started here yet.{' '}
        {isArchived
          ? 'It goes on waiting once somebody restores the flow.'
          : 'It starts by itself once all connected instances have it, but checks nothing while the flow is off here.'}
      </Line>
    );
  }
  if (isArchived) {
    return null;
  }
  if (!health) {
    return hasFailed ? (
      <Line icon={<CircleHelp aria-hidden />}>Whether it works could not be loaded.</Line>
    ) : null;
  }
  if (isWaiting(setting)) {
    return <Missing services={health.missing} />;
  }
  return (
    <>
      {!hidesArrival && <Arrival health={health} readiness={readiness} setting={setting} />}
      {/* Where the flow is off, nothing has to work. */}
      {setting.enabled && <Doubts health={health} />}
    </>
  );
}

interface ArrivalProps {
  health: Health;
  readiness: SettingRollout | undefined;
  setting: FlowSetting;
}

function Arrival({ health: { connected, late }, readiness, setting }: ArrivalProps) {
  const { startedAt } = setting.start;
  const total = sum(connected.map((it) => it.connectedInstances));
  const updated = sum(connected.map((it) => it.updatedInstances));
  const started = setting.enabled && startedAt !== null && (
    <>
      Started <DateTime at={startedAt} />.{' '}
    </>
  );
  if (total === 0) {
    return null;
  }
  if (late.length > 0) {
    // They had the version before it started, and only learn of the start with their next request.
    const isChanging =
      startedAt !== null &&
      Date.parse(startedAt) >= Date.parse(setting.modifiedAt) &&
      readiness?.services.every((it) => it.readyInstances >= it.connectedInstances);
    return (
      <Line icon={<Hourglass aria-hidden />}>
        {started}
        {isChanging
          ? `All connected instances have it and change to it one by one, ${updated} of ${total} so far.`
          : `Received by ${updated} of ${total} connected instances, not yet everywhere by ${names(late)}. Usually all have it in less than a minute.`}
      </Line>
    );
  }
  return (
    <Line icon={<CircleCheck aria-hidden />}>
      {started}
      {total === 1
        ? 'Received by the connected instance.'
        : `Received by all ${total} connected instances.`}
    </Line>
  );
}

function Missing({ services }: { services: readonly ServiceRollout[] }) {
  return (
    services.length > 0 && (
      <Line icon={<TriangleAlert className="text-warning" aria-hidden />}>
        No instance of <ServiceLinks services={services} /> is connected, so nothing is checked
        there
      </Line>
    )
  );
}

function Doubts({ health }: { health: Health }) {
  const { missing, silent, connected, stages } = health;
  const idle = stagesWithoutRequest(health);
  const last = stages
    .flatMap((it) => it.lastRequestAt ?? [])
    .toSorted((a, b) => Date.parse(b) - Date.parse(a))[0];
  return (
    <>
      <Missing services={missing} />
      {silent.length > 0 && (
        <Line icon={<MessageCircleQuestion className="text-warning" aria-hidden />}>
          {silenceText(silent)}
        </Line>
      )}
      {/* Without a service that is there, no request can come. */}
      {connected.length > 0 && idle.length > 0 && (
        <Line icon={<CircleDashed aria-hidden />}>
          {idle.length === stages.length
            ? 'No request yet at any stage. '
            : `No request yet at ${theStages(idle)}. `}
          {FIRST_REQUEST_DELAY}
        </Line>
      )}
      {idle.length === 0 && last && (
        <Line icon={<CircleCheck aria-hidden />}>
          Every stage has had requests, the last one <DateTime at={last} />
        </Line>
      )}
    </>
  );
}

/** Nothing is known about an instance that does not report, so nothing is claimed. */
export function silenceText(silent: readonly ServiceRollout[]): string {
  const total = sum(silent.map((it) => it.connectedInstances));
  const quiet = total - sum(silent.map((it) => it.reportingInstances));
  const who =
    quiet === total
      ? `${total === 1 ? 'the connected instance' : `all ${total} instances`} of ${names(silent)}`
      : `${quiet} of ${total} instances of ${names(silent)}`;
  return `Nothing is known about ${who}, which ${quiet === 1 ? 'has' : 'have'} not reported whether the flow works`;
}

const TONES = { danger: 'text-danger', warning: 'text-warning', muted: 'text-muted' } as const;

export function HealthSummaryLine({ summary: { text, tone } }: { summary: HealthSummary }) {
  const Icon = tone === 'muted' ? CircleDashed : TriangleAlert;
  return (
    <p className={cn('flex items-start gap-1.5 text-xs', TONES[tone])}>
      <Icon className="mt-px size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{text}</span>
    </p>
  );
}

function ServiceLinks({ services }: { services: readonly ServiceRollout[] }) {
  return services.map(({ serviceId, serviceName }, index) => (
    <Fragment key={serviceId}>
      {index > 0 && ', '}
      <Link to="/services/$serviceId" params={{ serviceId }} className={textLink()}>
        {serviceName}
      </Link>
    </Fragment>
  ));
}

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="mt-0.5 flex items-start gap-1.5 text-xs break-words text-muted [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0">
      {icon}
      <span className="min-w-0">{children}</span>
    </p>
  );
}

const sum = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0);
