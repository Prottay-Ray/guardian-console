import { useQuery } from '@tanstack/react-query';
import type { Environment, Service } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Badge } from '@/components/ui/badge';
import { environmentsQuery } from '@/features/environments';
import { lastSeenText } from './last-seen';
import { connectionsQuery } from './queries';

/** Where a service is connected now, in one line of the list. */
export function ServiceConnections({ service }: { service: Service }) {
  const environments = useQuery(environmentsQuery).data;
  const connections = useQuery(connectionsQuery(service.id));
  if (!environments || !connections.data) {
    return connections.isError ? <span className="text-muted">Could not be loaded</span> : null;
  }
  const inEnvironment = ({ id }: Environment) =>
    connections.data.items.find((it) => it.environmentId === id);
  const connected = environments.filter((it) => inEnvironment(it)?.connectedInstances);
  if (connected.length > 0) {
    return (
      <span className="flex flex-wrap gap-1">
        {connected.map(({ id, name }) => (
          <Badge key={id} tone="success">
            {name}
          </Badge>
        ))}
      </span>
    );
  }
  const lastSeenAt = connections.data.items
    .flatMap((it) => it.lastSeenAt ?? [])
    .toSorted((a, b) => Date.parse(b) - Date.parse(a))[0];
  return (
    <span className="text-muted">
      {lastSeenAt ? (
        <>
          Not connected, last seen <DateTime at={lastSeenAt} />
        </>
      ) : (
        lastSeenText(service.createdAt)
      )}
    </span>
  );
}
