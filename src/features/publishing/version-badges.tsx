import { useQuery } from '@tanstack/react-query';
import type { Flow, FlowVersion } from '@/api/types';
import { Badge } from '@/components/ui/badge';
import { environmentsQuery } from '@/features/environments';
import { environmentsRunning } from '@/features/flows';

/** Where a version runs. One that runs nowhere shows whether it could. */
export function VersionBadges({ flow, version }: { flow: Flow; version: FlowVersion }) {
  const environments = useQuery(environmentsQuery).data ?? [];
  const running = environmentsRunning(flow, environments, version.id);
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {running.map((environment) => (
        <Badge key={environment.id} tone="success">
          <span className="sr-only">Runs in </span>
          {environment.name}
        </Badge>
      ))}
      {version.status === 'DRAFT' ? (
        <Badge tone="warning">Draft</Badge>
      ) : (
        running.length === 0 && <Badge>Finalized</Badge>
      )}
    </span>
  );
}
