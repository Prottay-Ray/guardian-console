import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { Flow, FlowSetting, ServiceRollout } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/page';
import { TextButton } from '@/components/ui/text-link';
import {
  flowsQuery,
  isFault,
  NewFlowButtons,
  NewFlowDialogs,
  rolloutQuery,
  UnsavedFlows,
  type NewFlowWay,
} from '@/features/flows';
import { AddServiceDialog, connectionsQuery, servicesQuery } from '@/features/services';
import { cn } from '@/lib/cn';
import { safeStorage } from '@/lib/storage';
import { usePolling } from '@/lib/use-polling';

const REFRESH_MS = 15_000;
const HIDDEN_KEY = 'guardian.first-steps-hidden';
/** With more published flows than this, nobody is at the first steps, even when no service runs. */
const FIRST_FLOWS = 3;

/**
 * Leads an administrator from an empty installation to the first flow that checks requests. It shows
 * what the server knows, and goes away for good once a running service has a flow.
 */
export function FirstSteps() {
  const [isHidden, setHidden] = useState(() => safeStorage.get(HIDDEN_KEY) !== null);
  return isHidden ? null : <StepsUntilDone onHide={() => setHidden(hideForGood())} />;
}

function hideForGood(): true {
  safeStorage.set(HIDDEN_KEY, 'true');
  return true;
}

function StepsUntilDone({ onHide }: { onHide: () => void }) {
  const flows = useInfiniteQuery(flowsQuery({})).data?.pages[0]?.items;
  const services = useQuery(servicesQuery).data;
  const published = flows?.filter((flow) => flow.settings.length > 0) ?? [];
  const isBeginning = published.length <= FIRST_FLOWS;
  const arrival = useArrival(isBeginning ? published : []);
  const isDone = arrival?.hasArrived;
  useEffect(() => {
    if (isDone) {
      hideForGood();
    }
  }, [isDone]);
  if (!flows || !services || !isBeginning || !arrival || isDone) {
    return null;
  }
  return (
    <>
      <UnsavedFlows />
      <Steps
        serviceIds={services.map(({ id }) => id)}
        flow={arrival.broken ?? published[0] ?? flows[0]}
        waitingFor={arrival.waitingFor}
        isBroken={arrival.broken !== undefined}
        onHide={onHide}
      />
    </>
  );
}

/**
 * Whether a service has got any of these flows, or `undefined` while it is loading. A service that is
 * not connected now, but was after the flow was published, had it too.
 */
function useArrival(flows: readonly Flow[]) {
  const settings = flows.flatMap((flow) => flow.settings);
  const places = flows.flatMap((flow) =>
    [...new Set(flow.settings.map((it) => it.environmentId))].map((id) =>
      rolloutQuery(flow.id, id),
    ),
  );
  const refetchInterval = usePolling(REFRESH_MS);
  const rollouts = useQueries({
    queries: places.map((query) => ({ ...query, refetchInterval })),
  });
  const parts = rollouts.flatMap((it) => it.data?.items ?? []);
  const waiting = rollouts
    .flatMap((it) => it.data?.settings ?? [])
    .filter((it) => it.start.state === 'WAITING');
  const serviceIds = [...new Set(parts.map((it) => it.serviceId))];
  const connections = useQueries({ queries: serviceIds.map(connectionsQuery) });
  if ([...rollouts, ...connections].some((it) => it.isPending)) {
    return undefined;
  }
  const wasThere = ({ serviceId, settingId }: ServiceRollout) => {
    const setting = settings.find((it) => it.id === settingId);
    const seen = connections[serviceIds.indexOf(serviceId)]?.data?.items.find(
      (it) => it.environmentId === setting?.environmentId,
    )?.lastSeenAt;
    return setting !== undefined && isAfter(seen, setting);
  };
  const broken = parts.find((it) => it.problems.some(isFault));
  return {
    // Whoever has the flow but cannot use all of it protects less than people believe.
    hasArrived: parts.some(
      (it) =>
        // Until the version starts, the service checks nothing.
        !waiting.some(({ settingId }) => settingId === it.settingId) &&
        (works(it) || (it.connectedInstances === 0 && wasThere(it))),
    ),
    broken: flows.find((flow) => flow.settings.some((it) => broken?.settingId === it.id)),
    waitingFor: parts.find((it) => it.connectedInstances === 0) ?? (broken ? undefined : parts[0]),
  };
}

const works = ({ updatedInstances, reportingInstances, problems }: ServiceRollout) =>
  updatedInstances > 0 && reportingInstances > 0 && !problems.some(isFault);

const isAfter = (seen: string | null | undefined, { publishedAt }: FlowSetting) =>
  typeof seen === 'string' && Date.parse(seen) > Date.parse(publishedAt);

interface StepsProps {
  serviceIds: number[];
  flow: Flow | undefined;
  /** A service that has to connect before the published flow checks anything. */
  waitingFor: ServiceRollout | undefined;
  /** A running service has the published flow, but cannot do everything in it. */
  isBroken: boolean;
  onHide: () => void;
}

function Steps({ serviceIds, flow, waitingFor, isBroken, onHide }: StepsProps) {
  const [dialog, setDialog] = useState<'service' | NewFlowWay | null>(null);
  const isPublished = (flow?.settings.length ?? 0) > 0;
  const firstService = waitingFor?.serviceId ?? serviceIds[0];
  const wasSeen = useQueries({ queries: serviceIds.map(connectionsQuery) }).some((it) =>
    it.data?.items.some((connection) => connection.lastSeenAt !== null),
  );
  const isFinalized = flow?.newestVersion.status === 'FINALIZED';
  const steps: StepProps[] = [
    {
      title: 'Add a service',
      text: 'The backend whose requests you want to protect.',
      isDone: firstService !== undefined,
      action: (look) => (
        <Button {...look} onClick={() => setDialog('service')}>
          Add service
        </Button>
      ),
    },
    {
      title: waitingFor ? `Connect ${waitingFor.serviceName}` : 'Connect it',
      text: waitingFor?.connectedInstances
        ? 'The flow is published, and starts by itself as soon as all running instances have it. Usually that takes seconds.'
        : waitingFor
          ? 'The flow is published, but no running instance has it yet, so it checks nothing. Generate a credential, give it to the Guardian SDK in the service, and start the service.'
          : 'Generate a credential for Development, give it to the Guardian SDK in the service, and start the service. The flow can be built before that.',
      // Once a flow is published, only a service that has it counts, and then these steps are over.
      isDone: wasSeen && (!isPublished || (isBroken && !waitingFor)),
      action: (look) =>
        firstService !== undefined && (
          <Button {...look} asChild>
            <Link to="/services/$serviceId" params={{ serviceId: firstService }}>
              Open the service
            </Link>
          </Button>
        ),
    },
    {
      title: 'Build a flow',
      text: 'The requests that belong together, in the order they must come in. Finalize it when it has no problems.',
      isDone: isFinalized,
      action: (look) =>
        flow ? (
          <Button {...look} asChild>
            <Link to="/flows/$flowId" params={{ flowId: flow.id }}>
              Open the flow
            </Link>
          </Button>
        ) : (
          firstService !== undefined && (
            <NewFlowButtons isMain={look.variant === 'primary'} onChoose={setDialog} />
          )
        ),
    },
    {
      title: isBroken ? 'Correct what does not work' : 'Publish it to Development',
      text: isBroken
        ? 'The flow is published, but it does not protect everything yet. The page of the flow says what is wrong and what to do.'
        : 'Begin with the mode Monitor. The version starts by itself once the service has it. Guardian then reports what it would block, and lets every request through.',
      isDone: isPublished && !isBroken,
      action: (look) =>
        flow &&
        isFinalized && (
          <Button {...look} asChild>
            <Link
              to="/flows/$flowId"
              params={{ flowId: flow.id }}
              search={{ tab: isBroken ? 'overview' : 'environments' }}
            >
              {isBroken ? 'See what is wrong' : 'Choose where it runs'}
            </Link>
          </Button>
        ),
    },
  ];
  const next = steps.find((step) => !step.isDone);
  return (
    <Panel>
      <div className="px-5 pt-5 pb-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base">Protect your first requests</h2>
          <TextButton variant="muted" aria-label="Hide the first steps" onClick={onHide}>
            Hide
          </TextButton>
        </div>
        <p className="text-muted">
          Guardian checks that the requests of one user come in the right order and in time, such as
          paying only after booking. Four steps lead there, and this page shows the next one until a
          service uses the first flow.
        </p>
      </div>
      <ol>
        {steps.map((step) => (
          <Step key={step.title} {...step} isNext={step === next} />
        ))}
      </ol>
      {dialog === 'service' ? (
        <AddServiceDialog onClose={() => setDialog(null)} />
      ) : (
        <NewFlowDialogs way={dialog} projectId={undefined} onClose={() => setDialog(null)} />
      )}
    </Panel>
  );
}

interface StepProps {
  title: string;
  text: string;
  isDone: boolean;
  /** Missing while an earlier step has to come first. */
  action: (look: { variant?: 'primary' }) => ReactNode;
}

function Step({ title, text, isDone, isNext, action }: StepProps & { isNext: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3 first:border-0">
      <span
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full border',
          isDone ? 'border-transparent bg-success-soft text-success' : 'border-line-strong',
        )}
      >
        {isDone && <Check className="size-4" aria-label="Done" />}
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <h3>{title}</h3>
        <p className="text-muted">{text}</p>
      </div>
      {!isDone && action(isNext ? { variant: 'primary' } : {})}
    </li>
  );
}
