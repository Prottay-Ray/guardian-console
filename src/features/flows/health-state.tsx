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
import type { EnforcementMode, ServiceRollout } from '@/api/types';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import {
  FIRST_REQUEST_DELAY,
  listed,
  names,
  problemTexts,
  stageNames,
  stagesWithoutRequest,
  type Health,
  type HealthProblem,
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
      {setting.enabled && <Doubts health={health} />}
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

function Doubts({ health }: { health: Health }) {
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
          {FIRST_REQUEST_DELAY}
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

interface HealthProblemsProps {
  problems: readonly HealthProblem[];
  mode: EnforcementMode;
  /** What does not work, such as "This does not work in Production". */
  title: string;
  /** Shown beside the name of the stage, which is not repeated then. */
  isOneStage?: boolean;
  /** `warning` where it is told as a hint. */
  tone?: 'danger' | 'warning';
  className?: string;
}

/** Everything that does not work: what, where, in how many instances, and what to do. */
export function HealthProblems({
  problems,
  mode,
  title,
  isOneStage = false,
  tone = 'danger',
  className,
}: HealthProblemsProps) {
  if (problems.length === 0) {
    return null;
  }
  return (
    <Notice tone={tone} className={className}>
      <p className="font-medium">{title}</p>
      <ul className="mt-1 flex flex-col gap-2">
        {problemTexts(problems, mode).map(({ subjects, what, toDo, instances }) => (
          <li key={`${what} ${instances}`}>
            {!isOneStage && <span className="font-medium">{listed(subjects, 10)} </span>}
            <span className="text-xs text-muted">{instances}</span>
            <p>
              {what} <span className="font-medium">{toDo}</span>
            </p>
          </li>
        ))}
      </ul>
    </Notice>
  );
}

/** The problems of a setting that is on. */
export function SettingProblems(props: HealthRequest & { title: string; className?: string }) {
  const { setting, title, className } = props;
  const { health } = useHealth(props);
  return (
    setting.enabled &&
    health && (
      <HealthProblems
        problems={health.problems}
        mode={setting.enforcementMode}
        title={title}
        className={className}
      />
    )
  );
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
