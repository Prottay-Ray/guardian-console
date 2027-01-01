import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { Environment, Service, ServiceConnection } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Badge } from '@/components/ui/badge';
import { TextButton } from '@/components/ui/text-link';
import { useIsAdmin } from '@/features/auth';
import { plural } from '@/lib/format';
import { usePolling } from '@/lib/use-polling';
import { InstancesDialog } from './instances-dialog';
import { lastSeenText } from './last-seen';
import { connectionsQuery } from './queries';

const REFRESH_MS = 15_000;

/** Whether a service reaches Guardian, kept up to date while the page is open. */
export function useConnections(serviceId: number) {
  return useQuery({ ...connectionsQuery(serviceId), refetchInterval: usePolling(REFRESH_MS) });
}

interface ConnectionStateProps {
  service: Service;
  environment: Environment;
  /** When its first credential here was created. Without one, nothing could connect. */
  firstCredentialAt?: string | undefined;
}

/** Answers whether the service is connected in one environment. */
export function ConnectionState({
  service,
  environment,
  firstCredentialAt = service.createdAt,
}: ConnectionStateProps) {
  const isAdmin = useIsAdmin();
  const connections = useConnections(service.id);
  const [isListing, setListing] = useState(false);
  const connection = connections.data?.items.find((it) => it.environmentId === environment.id);
  if (!connection) {
    return connections.isLoadingError ? (
      <p className="text-muted">Whether it is connected could not be loaded.</p>
    ) : null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <State connection={connection} possibleSince={firstCredentialAt} />
      {isAdmin && connection.lastSeenAt && (
        <TextButton
          aria-label={`Instances in ${environment.name}`}
          onClick={() => setListing(true)}
        >
          Show instances
        </TextButton>
      )}
      {isListing && (
        <InstancesDialog
          service={service}
          environment={environment}
          onClose={() => setListing(false)}
        />
      )}
    </div>
  );
}

interface StateProps {
  connection: ServiceConnection;
  possibleSince: string;
}

function State({ connection, possibleSince }: StateProps) {
  const { connectedInstances, lastSeenAt } = connection;
  if (connectedInstances > 0) {
    return (
      <>
        <Badge tone="success">Connected</Badge> {plural(connectedInstances, 'instance')}
      </>
    );
  }
  return lastSeenAt ? (
    <>
      <Badge tone="warning">Not connected</Badge>
      <span className="text-muted">
        Last seen <DateTime at={lastSeenAt} />
      </span>
    </>
  ) : (
    <>
      <Badge>Not connected</Badge>
      <span className="text-muted">{lastSeenText(possibleSince)}</span>
    </>
  );
}
