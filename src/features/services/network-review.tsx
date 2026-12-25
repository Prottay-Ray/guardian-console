import { useState } from 'react';
import type { AllowedNetwork, Environment, Service, ServiceInstance } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { plural } from '@/lib/format';
import { addressesOf, refusedInstances, type NetworkChanges } from './network-changes';

interface NetworkReviewProps {
  service: Service;
  environment: Environment;
  networks: AllowedNetwork[];
  changes: NetworkChanges;
  /** The instances that are connected at the moment. */
  connected: ServiceInstance[];
  canLockOut: boolean;
  isPending: boolean;
  onBack: () => void;
  onSave: () => void;
}

/** What a new list does, and above all whom it locks out. */
export function NetworkReview(props: NetworkReviewProps) {
  const { service, environment, networks, changes, connected, isPending, onBack, onSave } = props;
  const [isChecked, setChecked] = useState(false);
  const refused = props.canLockOut ? refusedInstances(connected, networks) : [];
  // Without connected instances to compare with, only a person can know.
  const isUnknown = props.canLockOut && (refused === null || connected.length === 0);
  const isRisky = isUnknown || (refused !== null && refused.length > 0);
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
            variant={isRisky ? 'warning' : 'primary'}
            disabled={isRisky && !isChecked}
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
        {isUnknown && (
          <Notice tone="warning">
            If {service.name} runs in {environment.name} from anywhere else, Guardian refuses it at
            once. {REFUSED_EFFECT}
          </Notice>
        )}
        {refused && refused.length > 0 && (
          <Notice tone="warning">
            <p className="font-medium">{lockOutText(refused.length, connected.length)}</p>
            <RefusedAddresses refused={refused} />
            <p>{REFUSED_EFFECT}</p>
          </Notice>
        )}
        {props.canLockOut && !isRisky && (
          <Notice>
            {connected.length === 1
              ? 'The connected instance can still connect.'
              : `All ${connected.length} connected instances can still connect.`}{' '}
            Others that start later need an allowed address too.
          </Notice>
        )}
        {isRisky && (
          <Checkbox
            label={
              isUnknown
                ? `I have checked from which addresses ${service.name} connects`
                : `Lock out ${plural(refused?.length ?? 0, 'instance')}`
            }
            checked={isChecked}
            onChange={(event) => setChecked(event.target.checked)}
          />
        )}
      </div>
    </Dialog>
  );
}

function lockOutText(refused: number, connected: number): string {
  if (refused < connected) {
    return `This locks out ${refused} of ${connected} connected instances:`;
  }
  return connected === 1
    ? 'This locks out the only connected instance:'
    : `This locks out all ${connected} connected instances:`;
}

const REFUSED_EFFECT =
  'What is running goes on with the flows it has, but gets no changes, and it cannot start again. Guardian answers as for a wrong secret, and only the log of guardian-server names the reason.';

const SHOWN_ADDRESSES = 10;

function RefusedAddresses({ refused }: { refused: ServiceInstance[] }) {
  const addresses = [...addressesOf(refused)];
  const more = addresses.length - SHOWN_ADDRESSES;
  return (
    <ul className="my-1">
      {addresses.slice(0, SHOWN_ADDRESSES).map(([address, count]) => (
        <li key={address}>
          <span className="font-mono text-xs">{address}</span> with {plural(count, 'instance')}
        </li>
      ))}
      {more > 0 && <li>And {plural(more, 'other address', 'other addresses')}</li>}
    </ul>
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
