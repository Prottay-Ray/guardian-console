import { useQuery } from '@tanstack/react-query';
import type { Flow, FlowVersion } from '@/api/types';
import { Badge } from '@/components/ui/badge';
import { environmentsQuery } from '@/features/environments';
import { environmentsUsing, waitingFor, WaitsMark } from '@/features/flows';
import { textFor } from '@/lib/known';

const LABELS = { FINALIZED: 'Finalized' };

/** Where a version runs. One that runs nowhere shows whether it could. */
export function VersionBadges({ flow, version }: { flow: Flow; version: FlowVersion }) {
  const environments = useQuery(environmentsQuery).data ?? [];
  const running = environmentsUsing(flow, environments, version.id);
  const waiting = waitingFor(flow, environments, version.id);
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      {running.map((environment) => (
        <Badge key={environment.id} tone="success">
          <span className="sr-only">Runs in </span>
          {environment.name}
        </Badge>
      ))}
      {waiting.map(({ environment, setting }) => (
        <span key={environment.id} className="inline-flex items-center gap-x-1.5">
          <Badge>{environment.name}</Badge>
          <WaitsMark start={setting.start} />
        </span>
      ))}
      {version.status === 'DRAFT' ? (
        <Badge tone="warning">Draft</Badge>
      ) : (
        running.length + waiting.length === 0 && <Badge>{textFor(LABELS, version.status)}</Badge>
      )}
    </span>
  );
}
