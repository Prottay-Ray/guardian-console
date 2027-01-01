import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { Environment, Flow, FlowGraph, FlowSetting, FlowVersion } from '@/api/types';
import { QueryPanel } from '@/components/query-panel';
import { Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { textLink, TextButton } from '@/components/ui/text-link';
import { environmentsQuery } from '@/features/environments';
import {
  factsOf,
  FlowCanvas,
  nameOf,
  NO_SELECTION,
  serviceNameOf,
  StageDetails,
  StageFacts,
  stagesInOrder,
} from '@/features/flow-graph';
import { healthOf, isWaiting, rolloutQuery } from '@/features/flows';
import { useServiceNames } from '@/features/services';
import { drawnVersionQuery } from '@/features/versions';
import { useMediaQuery } from '@/lib/use-media-query';
import { shownVersion } from './shown-version';
import { healthMarks, StageHealth } from './stage-health';
import { WhatComesNext } from './what-comes-next';
import { WhereItRuns } from './where-it-runs';

interface FlowOverviewProps {
  flow: Flow;
  /** Newest first. */
  versions: FlowVersion[];
}

/** What the flow does, where it runs and what is about to change, at one glance. */
export function FlowOverview({ flow, versions }: FlowOverviewProps) {
  const environments = useQuery(environmentsQuery);
  if (!environments.data) {
    return <QueryPanel query={environments}>{() => null}</QueryPanel>;
  }
  const { version, environment, setting, waits } = shownVersion(flow, environments.data, versions);
  return (
    version && (
      <Overview
        flow={flow}
        versions={versions}
        environments={environments.data}
        shown={version}
        runsIn={environment}
        setting={setting}
        waits={waits}
      />
    )
  );
}

interface OverviewProps extends FlowOverviewProps {
  environments: Environment[];
  shown: FlowVersion;
  /** The environment that the version was chosen for. */
  runsIn: Environment | undefined;
  setting: FlowSetting | undefined;
  /** The version has not started there yet. */
  waits: boolean;
}

function Overview(props: OverviewProps) {
  const { flow, versions, environments, shown, runsIn, setting, waits } = props;
  // Without room for both, a canvas would also catch the finger that scrolls the page.
  const isWide = useMediaQuery('(min-width: 64rem)');
  const detail = useQuery(drawnVersionQuery(flow.id, shown.id));
  const serviceNames = useServiceNames();
  // A selected stage belongs to its version. The rest stays when a version starts and is drawn instead,
  // because whoever watched it wait wants to read that it has started.
  const [selection, setSelection] = useState(NO_SELECTION);
  const [drawnId, setDrawnId] = useState(shown.id);
  if (drawnId !== shown.id) {
    setDrawnId(shown.id);
    setSelection(NO_SELECTION);
  }
  const health = useShownHealth(flow.id, setting);
  const facts = useRef<HTMLDivElement>(null);
  const graph = detail.data?.graph;
  const stage = isWide && graph?.stages.find((it) => it.stageKey === selection.stageKeys[0]);

  const healthOfStage = (stageKey: string) =>
    health && setting && runsIn ? (
      <StageHealth
        health={health.health}
        setting={setting}
        stageKey={stageKey}
        place={runsIn.name}
      />
    ) : null;

  const picture = (
    <div className="flex min-w-0 flex-col">
      <p className="border-b border-line px-5 py-2.5 text-muted">
        <Link
          to="/flows/$flowId/versions/$versionId"
          params={{ flowId: flow.id, versionId: shown.id }}
          className={textLink({ variant: 'title', className: 'text-ink' })}
        >
          Version {shown.version}
        </Link>
        {!runsIn
          ? ', which does not run anywhere'
          : waits
            ? `, which waits to start in ${runsIn.name}`
            : `, as it runs in ${runsIn.name}`}
      </p>
      <div className="min-h-0 flex-1">
        {detail.isLoadingError ? (
          <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
        ) : !graph ? (
          <LoadingRows />
        ) : graph.stages.length === 0 ? (
          <EmptyState title="This version has no stages" />
        ) : isWide ? (
          <FlowCanvas
            startsReadable
            key={shown.id}
            label={`Stages of version ${shown.version}`}
            graph={graph}
            serviceNames={serviceNames}
            health={health?.marks}
            selection={selection}
            onSelectionChange={setSelection}
          />
        ) : (
          <StageList graph={graph} serviceNames={serviceNames} healthOfStage={healthOfStage} />
        )}
      </div>
    </div>
  );

  return (
    <Panel fills className="lg:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]">
      {isWide && picture}
      <div
        ref={facts}
        tabIndex={-1}
        className="flex flex-col gap-6 border-line p-5 outline-none max-lg:border-b lg:overflow-y-auto lg:border-l"
      >
        {graph && stage ? (
          <div>
            <TextButton
              variant="muted"
              className="mb-3 flex items-center gap-1"
              onClick={() => {
                setSelection(NO_SELECTION);
                // This button is gone then, and the focus with it.
                facts.current?.focus();
              }}
            >
              <ChevronLeft className="size-4" aria-hidden /> Where it runs
            </TextButton>
            <StageDetails
              graph={graph}
              stage={stage}
              serviceName={serviceNameOf({ serviceNames }, stage.serviceId)}
              health={healthOfStage(stage.stageKey)}
            />
          </div>
        ) : (
          <>
            <WhereItRuns flow={flow} environments={environments} />
            <WhatComesNext
              flow={flow}
              versions={versions}
              shown={shown}
              environments={environments}
              runs={runsIn !== undefined}
            />
          </>
        )}
      </div>
      {!isWide && picture}
    </Panel>
  );
}

/** What is known about the version that is drawn. Where the flow shows its state, it is kept up to date. */
function useShownHealth(flowId: number, setting: FlowSetting | undefined) {
  const rollout = useQuery({
    ...rolloutQuery(flowId, setting?.environmentId ?? 0),
    enabled: setting !== undefined,
  }).data;
  return useMemo(() => {
    if (!rollout || !setting) {
      return undefined;
    }
    const health = healthOf(setting, rollout);
    return { health, marks: healthMarks(health, isWaiting(setting)) };
  }, [rollout, setting]);
}

interface StageListProps {
  graph: FlowGraph;
  serviceNames: ReadonlyMap<number, string>;
  healthOfStage: (stageKey: string) => ReactNode;
}

function StageList({ graph, serviceNames, healthOfStage }: StageListProps) {
  const facts = factsOf(graph, serviceNames);
  return (
    <ol aria-label="Stages" className="divide-y divide-line">
      {stagesInOrder(graph).map((stage) => (
        <li key={stage.stageKey} className="px-5 py-3">
          <h3 className="break-words">{nameOf(stage)}</h3>
          <StageFacts stage={stage} facts={facts} />
          {healthOfStage(stage.stageKey)}
        </li>
      ))}
    </ol>
  );
}
