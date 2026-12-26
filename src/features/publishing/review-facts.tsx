import { useQueries, useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import type { Environment, Flow, FlowVersion } from '@/api/types';
import { environmentsQuery } from '@/features/environments';
import { publicationsQuery, versionQuery } from '@/features/flows';
import { connectionsQuery, useServiceNames } from '@/features/services';
import type { PlaceHealth } from './known-problems';
import {
  connectedFact,
  elsewhereFact,
  instancesIn,
  monitorFact,
  requestsFact,
  type Fact,
} from './publish-facts';

interface ReviewFactsProps {
  flow: Flow;
  version: FlowVersion;
  environment: Environment;
  isEnforcing: boolean;
  /** Where the version runs already. */
  places: readonly PlaceHealth[];
}

/** What someone would otherwise look up on three pages before they publish. */
export function ReviewFacts({ flow, version, environment, isEnforcing, places }: ReviewFactsProps) {
  const environments = useQuery(environmentsQuery).data;
  const publications = useQuery(publicationsQuery(flow.id));
  const connected = useConnectedFact(flow.id, version.id, environment.id);
  const others = environments?.filter((it) => it.id !== environment.id);
  const here = publications.data?.filter((it) => it.environmentId === environment.id);
  return (
    <section aria-label="Before you publish">
      <dl className="grid grid-cols-[6rem_1fr] gap-y-1.5 px-3">
        <Row label="Connected" fact={connected} />
        <Row
          label="Runs in"
          fact={
            others && publications.data
              ? elsewhereFact(flow, version.id, others, publications.data)
              : failed(publications.isError)
          }
        />
        {places.length > 0 && <Row label="Requests" fact={requestsFact(environment, places)} />}
        {isEnforcing && (
          <Row
            label="Monitored"
            fact={here ? monitorFact(version.id, here) : failed(publications.isError)}
          />
        )}
      </dl>
    </section>
  );
}

const failed = (isError: boolean): Fact | undefined =>
  isError ? { text: 'Could not be loaded', isWarning: false } : undefined;

function useConnectedFact(flowId: number, versionId: number, environmentId: number) {
  const names = useServiceNames();
  const detail = useQuery(versionQuery(flowId, versionId));
  const stages = detail.data?.graph.stages ?? [];
  const ids = [...new Set(stages.map((it) => it.serviceId))].filter((id) => id !== null);
  // Somebody may have started a service a moment ago.
  const connections = useQueries({
    queries: ids.map((id) => ({ ...connectionsQuery(id), staleTime: 0 })),
  });
  if (detail.isError || connections.some((it) => it.isError)) {
    return failed(true);
  }
  if (!detail.data || connections.some((it) => !it.data)) {
    return undefined;
  }
  return connectedFact(
    ids.map((id, index) => ({
      name: names.get(id) ?? `service ${id}`,
      connectedInstances: instancesIn(connections[index]?.data?.items ?? [], environmentId),
    })),
  );
}

function Row({ label, fact }: { label: string; fact: Fact | undefined }) {
  return (
    <div className="contents">
      <dt className="text-muted">{label}</dt>
      <dd className="flex min-w-0 items-start gap-1.5 break-words">
        {fact?.isWarning && (
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
        )}
        <span className="min-w-0">{fact ? fact.text : 'Loading…'}</span>
      </dd>
    </div>
  );
}
