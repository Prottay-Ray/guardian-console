import { useQuery } from '@tanstack/react-query';
import type { Environment, Flow, FlowVersion } from '@/api/types';
import { Badge } from '@/components/ui/badge';
import { environmentsQuery } from '@/features/environments';
import { effectiveFrom, environmentsRunning, settingsIn, TakesEffect } from '@/features/flows';
import { textFor } from '@/lib/known';

const LABELS = { FINALIZED: 'Finalized' };

/** Where a version runs. One that runs nowhere shows whether it could. */
export function VersionBadges({ flow, version }: { flow: Flow; version: FlowVersion }) {
  const environments = useQuery(environmentsQuery).data ?? [];
  const running = environmentsRunning(flow, environments, version.id);
  const effectiveIn = (environment: Environment) =>
    effectiveFrom(
      settingsIn(flow, environment.id).filter((setting) => setting.versionId === version.id),
    );
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {running.map((environment) => (
        <span key={environment.id} className="inline-flex flex-wrap items-center gap-x-1.5">
          <Badge tone="success">
            <span className="sr-only">Runs in </span>
            {environment.name}
          </Badge>
          <TakesEffect at={effectiveIn(environment)} />
        </span>
      ))}
      {version.status === 'DRAFT' ? (
        <Badge tone="warning">Draft</Badge>
      ) : (
        running.length === 0 && <Badge>{textFor(LABELS, version.status)}</Badge>
      )}
    </span>
  );
}
