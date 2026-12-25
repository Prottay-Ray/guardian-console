import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { servicesApi } from '@/api/endpoints';
import { ApiError, failureText, hasCode } from '@/api/errors';
import { MAX_NETWORKS, NAME_LENGTH } from '@/api/limits';
import type { AllowedNetwork, AllowedNetworks, Environment, Service } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { networkChanges, type NetworkChanges } from './network-changes';
import { allowedNetworksQuery } from './queries';

interface Row {
  id: string;
  network: string;
  description: string;
  error?: string | undefined;
}

const newRow = (network = '', description = ''): Row => ({
  id: crypto.randomUUID(),
  network,
  description,
});

const rowsOf = ({ networks }: AllowedNetworks): Row[] =>
  networks.length === 0
    ? [newRow()]
    : networks.map((it) => newRow(it.network, it.description ?? ''));

interface AllowedNetworksDialogProps {
  service: Service;
  environment: Environment;
  current: AllowedNetworks;
  isConnected: boolean;
  onClose: () => void;
}

/** Shows what a change does before it is saved, because it can shut out a running service. */
export function AllowedNetworksDialog(props: AllowedNetworksDialogProps) {
  const { service, environment, current, isConnected, onClose } = props;
  const queryClient = useQueryClient();
  const query = allowedNetworksQuery(service.id, environment.id);
  // What the user has seen. The list can change behind the dialog, and must not be overwritten then.
  const [seen, setSeen] = useState(current);
  const [rows, setRows] = useState(() => rowsOf(current));
  const [isReviewing, setReviewing] = useState(false);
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
      <Review
        {...{ service, environment, networks, changes }}
        canLockOut={changes.canLockOut && isConnected}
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
      description={`${service.name} can only connect to Guardian from these. An empty list allows every network.`}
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
          Guardian compares the address that it sees. Behind a load balancer, a proxy or NAT, that
          is often their address and not the one of the service itself. Ask the people who run your
          network which one leaves it.
        </Notice>
      </div>
    </Dialog>
  );
}

function NetworkRows({ rows, onChange }: { rows: Row[]; onChange: (rows: Row[]) => void }) {
  const edit = (id: string, changes: Partial<Row>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, error: undefined, ...changes } : row)));
  return (
    <div>
      <ul className="flex flex-col gap-3">
        {rows.map((row, index) => (
          <li key={row.id}>
            <div className="flex gap-2 max-sm:flex-wrap">
              <Input
                aria-label={`Network ${index + 1}`}
                aria-invalid={row.error ? true : undefined}
                aria-describedby={row.error ? `${row.id}-error` : undefined}
                className="font-mono text-xs"
                placeholder="10.0.0.0/8"
                canCopy={false}
                maxLength={NAME_LENGTH}
                value={row.network}
                onChange={(event) => edit(row.id, { network: event.target.value })}
              />
              <Input
                aria-label={`Description of network ${index + 1}`}
                placeholder="What it is, for example the office"
                canCopy={false}
                maxLength={NAME_LENGTH}
                value={row.description}
                onChange={(event) => edit(row.id, { description: event.target.value })}
              />
              <Button
                variant="ghost"
                size="icon"
                className="max-sm:ml-auto"
                aria-label={`Remove network ${index + 1}`}
                onClick={() => onChange(rows.filter((it) => it.id !== row.id))}
              >
                <X aria-hidden />
              </Button>
            </div>
            {row.error && (
              <p id={`${row.id}-error`} role="alert" className="mt-1 text-xs text-danger">
                {row.error}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        className="mt-3"
        disabled={rows.length >= MAX_NETWORKS}
        onClick={() => onChange([...rows, newRow()])}
      >
        <Plus aria-hidden /> Add a network
      </Button>
      <p className="mt-2 text-xs text-muted">
        An address such as 10.1.2.3, or a range such as 10.1.0.0/16. IPv4 or IPv6.
      </p>
    </div>
  );
}

interface ReviewProps {
  service: Service;
  environment: Environment;
  networks: AllowedNetwork[];
  changes: NetworkChanges;
  canLockOut: boolean;
  isPending: boolean;
  onBack: () => void;
  onSave: () => void;
}

function Review(props: ReviewProps) {
  const { service, environment, networks, changes, canLockOut, isPending, onBack, onSave } = props;
  const [isChecked, setChecked] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={() => !isPending && onBack()}
      className="max-w-xl"
      title={`Change the allowed networks for ${environment.name}?`}
      footer={
        <>
          <Button disabled={isPending} onClick={onBack}>
            Back
          </Button>
          <Button
            variant={canLockOut ? 'warning' : 'primary'}
            disabled={canLockOut && !isChecked}
            pending={isPending}
            onClick={onSave}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>{effectText(changes, service.name, networks.length)}</p>
        <NetworkList title="Can connect from now on" networks={changes.added} />
        <NetworkList title="Can no longer connect" networks={changes.removed} />
        {canLockOut && (
          <>
            <Notice tone="warning">
              If {service.name} runs in {environment.name} from anywhere else, Guardian refuses it
              at once. What is running goes on with the flows it has, but gets no changes, and it
              cannot start again. Guardian answers as for a wrong secret, and only the log of
              guardian-server names the reason.
            </Notice>
            <Checkbox
              label={`I have checked from which addresses ${service.name} connects`}
              checked={isChecked}
              onChange={(event) => setChecked(event.target.checked)}
            />
          </>
        )}
      </div>
    </Dialog>
  );
}

function NetworkList({ title, networks }: { title: string; networks: string[] }) {
  return (
    networks.length > 0 && (
      <div>
        <h3 className="font-medium">{title}</h3>
        <ul className="font-mono text-xs">
          {networks.map((network) => (
            <li key={network} className="break-words">
              {network}
            </li>
          ))}
        </ul>
      </div>
    )
  );
}

function effectText({ effect }: NetworkChanges, service: string, count: number): string {
  switch (effect) {
    case 'restricts':
      return `Until now ${service} can connect from every network. Afterwards it can only do so from ${count === 1 ? 'this one' : `these ${count}`}.`;
    case 'opens':
      return `The list is empty, so ${service} can connect from every network. Only its secret protects it then.`;
    case 'changes':
      return `${service} can connect from ${count === 1 ? 'one network' : `${count} networks`} afterwards.`;
    case 'none':
      return 'Only descriptions change. The same networks can connect as before.';
  }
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
