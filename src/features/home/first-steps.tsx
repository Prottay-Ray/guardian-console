import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Flow } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/ui/page';
import { flowsQuery, NewFlowDialog, UnsavedFlows } from '@/features/flows';
import { AddServiceDialog, connectionsQuery, servicesQuery } from '@/features/services';
import { cn } from '@/lib/cn';

/**
 * Leads an administrator from an empty installation to the first published flow. It shows what the
 * server knows and stores nothing, so it goes away by itself once a flow was published.
 */
export function FirstSteps() {
  const flows = useInfiniteQuery(flowsQuery({})).data?.pages[0]?.items;
  const services = useQuery(servicesQuery).data;
  if (!flows || !services || flows.some((flow) => flow.settings.length > 0)) {
    return null;
  }
  return (
    <>
      <UnsavedFlows />
      <Steps serviceIds={services.map(({ id }) => id)} flow={flows[0]} />
    </>
  );
}

function Steps({ serviceIds, flow }: { serviceIds: number[]; flow: Flow | undefined }) {
  const [dialog, setDialog] = useState<'service' | 'flow' | null>(null);
  const [firstService] = serviceIds;
  const isConnected = useQueries({ queries: serviceIds.map(connectionsQuery) }).some((it) =>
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
      title: 'Connect it',
      text: 'Generate a credential for Development, give it to the Guardian SDK in the service, and start the service. The flow can be built before that.',
      isDone: isConnected,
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
            <Button {...look} onClick={() => setDialog('flow')}>
              New flow
            </Button>
          )
        ),
    },
    {
      title: 'Publish it to Development',
      text: 'Begin with the mode Monitor. Guardian then reports what it would block, and lets every request through.',
      isDone: false,
      action: (look) =>
        flow &&
        isFinalized && (
          <Button {...look} asChild>
            <Link to="/flows/$flowId" params={{ flowId: flow.id }} search={{ tab: 'environments' }}>
              Choose where it runs
            </Link>
          </Button>
        ),
    },
  ];
  const next = steps.find((step) => !step.isDone);
  return (
    <Panel>
      <div className="px-5 pt-5 pb-2">
        <h2 className="text-base">Protect your first requests</h2>
        <p className="text-muted">
          Guardian checks that the requests of one user come in the right order and in time, such as
          paying only after booking. Four steps lead there, and this page shows the next one until
          the first flow is published.
        </p>
      </div>
      <ol>
        {steps.map((step) => (
          <Step key={step.title} {...step} isNext={step === next} />
        ))}
      </ol>
      {dialog === 'service' && <AddServiceDialog onClose={() => setDialog(null)} />}
      {dialog === 'flow' && <NewFlowDialog onClose={() => setDialog(null)} />}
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
