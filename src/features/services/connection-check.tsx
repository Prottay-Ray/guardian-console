import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, LoaderCircle } from 'lucide-react';
import { useEffect } from 'react';
import { plural } from '@/lib/format';
import { usePolling } from '@/lib/use-polling';
import { connectionsQuery, instancesQuery } from './queries';

const REFRESH_MS = 5000;

interface ConnectionCheckProps {
  serviceId: number;
  environmentId: number;
  credentialId: number;
}

/**
 * Turns to "connected" by itself once the service uses this credential. Another credential does not
 * count, or everything would look fine after a rotation that nobody has deployed.
 */
export function ConnectionCheck({ serviceId, environmentId, credentialId }: ConnectionCheckProps) {
  const instances = useQuery({
    ...instancesQuery(serviceId, environmentId),
    refetchInterval: usePolling(REFRESH_MS),
  });
  const connected = instances.data?.filter((it) => it.connected) ?? [];
  const current = connected.filter((it) => it.credentialId === credentialId).length;
  const isDone = current > 0 && current === connected.length;
  const queryClient = useQueryClient();
  // Otherwise the page behind the dialog still says "Never connected" after it is closed.
  useEffect(() => {
    if (isDone) {
      void queryClient.invalidateQueries(connectionsQuery(serviceId));
    }
  }, [isDone, queryClient, serviceId]);
  const Icon = isDone ? CircleCheck : LoaderCircle;
  return (
    <p
      role="status"
      className={`flex items-start gap-2 rounded-md px-3 py-2 ${isDone ? 'bg-success-soft' : 'bg-hover'}`}
    >
      <Icon
        className={`mt-0.5 size-4 shrink-0 ${isDone ? 'text-success' : 'animate-spin text-muted'}`}
        aria-hidden
      />
      {isDone
        ? `Connected. ${plural(current, 'instance')} with credential ${credentialId}.`
        : waitingText(current, connected.length, credentialId)}
    </p>
  );
}

function waitingText(current: number, connected: number, credentialId: number): string {
  if (connected === 0) {
    return 'Waiting for the service to connect. This changes by itself.';
  }
  return `${current} of ${plural(connected, 'connected instance')} ${current === 1 ? 'uses' : 'use'} credential ${credentialId}. The others still use another one.`;
}
