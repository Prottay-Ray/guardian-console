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
import type { ServiceRollout } from '@/api/types';
import { textLink } from '@/components/ui/text-link';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { useIsAhead } from '@/lib/use-moments';
import {
  FIRST_REQUEST_DELAY,
  FIRST_REQUEST_LATER,
  names,
  stageNames,
  stagesWithoutRequest,
  type Health,
} from './health';
import type { HealthSummary } from './health-summary';
import { useHealth, type HealthRequest } from './use-health';

/**
 * Whether a setting does what it promises: how far it has arrived, which service is not there, and
 * where no request came yet. Problems are in `HealthProblems`, because they need more room.
 */
export function HealthState(props: HealthRequest) {
  const { setting } = props;
  const { health, hasFailed } = useHealth(props);
  if (!health) {
    return hasFailed ? (
      <Line icon={<CircleHelp aria-hidden />}>Whether it works could not be loaded.</Line>
    ) : null;
  }
  return (
    <>
      <Arrival health={health} />
      {/* Where the flow is off, nothing has to work. */}
      {setting.enabled && <Doubts health={health} effectiveAt={setting.effectiveAt} />}
    </>
  );
}

function Arrival({ health: { connected, late } }: { health: Health }) {
  const total = sum(connected.map((it) => it.connectedInstances));
  const updated = sum(connected.map((it) => it.updatedInstances));
  if (late.length > 0) {
    return (
      <Line icon={<Hourglass className="text-warning" aria-hidden />}>
        Received by {updated} of {total} connected instances. Waiting for {names(late)}.
      </Line>
    );
  }
  return total === 0 ? null : (
    <Line icon={<CircleCheck aria-hidden />}>
      {total === 1
        ? 'Received by the connected instance'
        : `Received by all ${total} connected instances`}
    </Line>
  );
}

function Doubts({ health, effectiveAt }: { health: Health; effectiveAt: string }) {
  const isAhead = useIsAhead(effectiveAt);
  const { missing, silent, connected, stages } = health;
  const idle = stagesWithoutRequest(health);
  const last = stages
    .flatMap((it) => it.lastRequestAt ?? [])
    .toSorted((a, b) => Date.parse(b) - Date.parse(a))[0];
  return (
    <>
      {missing.length > 0 && (
        <Line icon={<TriangleAlert className="text-warning" aria-hidden />}>
          No instance of <ServiceLinks services={missing} /> is connected, so nothing is checked
          there
        </Line>
      )}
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
            : `No request yet at ${stageNames(idle)}. `}
          {isAhead ? FIRST_REQUEST_LATER : FIRST_REQUEST_DELAY}
        </Line>
      )}
      {idle.length === 0 && last && (
        <Line icon={<CircleCheck aria-hidden />}>
          Every stage has had requests, the last one {formatDateTime(last)}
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
