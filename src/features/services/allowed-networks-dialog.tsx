import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { servicesApi } from '@/api/endpoints';
import { ApiError, failureText, hasCode } from '@/api/errors';
import type {
  AllowedNetwork,
  AllowedNetworks,
  Environment,
  Service,
  ServiceInstance,
} from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { plural } from '@/lib/format';
import { usePolling } from '@/lib/use-polling';
import { addressesOf, networkChanges } from './network-changes';
import { NetworkReview } from './network-review';
import { NetworkRows, newRow, type Row } from './network-rows';
import { allowedNetworksQuery, instancesQuery } from './queries';

const REFRESH_MS = 15_000;

const rowsOf = ({ networks }: AllowedNetworks): Row[] =>
  networks.length === 0
    ? [newRow()]
    : networks.map((it) => newRow(it.network, it.description ?? ''));

interface AllowedNetworksDialogProps {
  service: Service;
  environment: Environment;
  current: AllowedNetworks;
  /** Whether the service has a credential that works. */
  canSignIn: boolean;
  onClose: () => void;
}

/** Shows what a change does before it is saved, because it can shut out a running service. */
export function AllowedNetworksDialog(props: AllowedNetworksDialogProps) {
  const { service, environment, current, canSignIn, onClose } = props;
  const queryClient = useQueryClient();
  const query = allowedNetworksQuery(service.id, environment.id);
  // What the user has seen. The list can change behind the dialog, and must not be overwritten then.
  const [seen, setSeen] = useState(current);
  const [rows, setRows] = useState(() => rowsOf(current));
  const [isReviewing, setReviewing] = useState(false);
  const instances = useQuery({
    ...instancesQuery(service.id, environment.id),
    refetchInterval: usePolling(REFRESH_MS),
  });
  const connected = instances.data?.filter((it) => it.connected) ?? [];
  const filled = rows.filter((row) => row.network.trim() !== '');
  const networks: AllowedNetwork[] = filled.map((row) => ({
    network: row.network.trim(),
    description: row.description.trim() || null,
  }));
  const save = useMutation({
    mutationFn: () =>
      servicesApi.replaceNetworks(service.id, environment.id, seen.revision, networks),
    onSuccess: (saved) => {
      queryClient.setQueryData(query.queryKey, saved);
      toast.success(`Allowed networks for ${environment.name} saved`);
      onClose();
    },
    onError: (error) => {
      setReviewing(false);
      setRows(withErrors(rows, filled, error));
    },
  });
  const restart = useMutation({
    mutationFn: () => queryClient.query({ ...query, staleTime: 0 }),
    onSuccess: (latest) => {
      setSeen(latest);
      setRows(rowsOf(latest));
      save.reset();
    },
  });
  const change = (next: Row[]) => {
    setRows(next);
    save.reset();
  };
  const isStale = hasCode(save.error, 'STALE_EDIT');
  const hasRowErrors = rows.some((row) => row.error);
  const changes = networkChanges(seen.networks, networks);
  const isUnchanged = JSON.stringify(networks) === JSON.stringify(seen.networks);
  if (isReviewing) {
    return (
      <NetworkReview
        {...{ service, environment, networks, changes, connected }}
        canLockOut={changes.canLockOut && canSignIn}
        isPending={save.isPending}
        onBack={() => setReviewing(false)}
        onSave={() => save.mutate()}
      />
    );
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      className="max-w-xl"
      title={`Allowed networks for ${environment.name}`}
      description={`${service.name} can only connect to Guardian from these IP addresses and ranges. An empty list allows every network.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={isUnchanged || isStale}
            onClick={() => setReviewing(true)}
          >
            Review change
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {isStale ? (
          <Notice
            tone="danger"
            action={
              <Button size="sm" pending={restart.isPending} onClick={() => restart.mutate()}>
                Start again from the current list
              </Button>
            }
          >
            Someone else changed these networks in the meantime, so nothing was saved.
          </Notice>
        ) : (
          failureText(save.error) &&
          !hasRowErrors && <Notice tone="danger">{failureText(save.error)}</Notice>
        )}
        <NetworkRows rows={rows} onChange={change} />
        <Notice>
          {connected.length > 0 && (
            <p className="mb-2">
              At the moment, {service.name} connects from {addressList(connected)}.
            </p>
          )}
          Guardian compares the address that it sees. Behind a load balancer, a proxy or NAT, that
          is often their address and not the one of the service itself. Ask the people who run your
          network which one leaves it.
        </Notice>
      </div>
    </Dialog>
  );
}

const SHOWN_ADDRESSES = 5;

function addressList(connected: readonly ServiceInstance[]): string {
  const addresses = [...addressesOf(connected).keys()];
  const more = addresses.length - SHOWN_ADDRESSES;
  const shown = addresses.slice(0, SHOWN_ADDRESSES).join(', ');
  return more > 0 ? `${shown} and ${plural(more, 'other address', 'other addresses')}` : shown;
}

/** The server names the wrong entries by their place among those that were sent. */
function withErrors(rows: Row[], sent: Row[], error: unknown): Row[] {
  const messages = new Map(
    error instanceof ApiError
      ? error.fieldErrors.map(({ field, message }) => [
          sent[Number(/^networks\[(\d+)\]/.exec(field)?.[1])]?.id,
          message,
        ])
      : [],
  );
  return rows.map((row) => ({ ...row, error: messages.get(row.id) }));
}
