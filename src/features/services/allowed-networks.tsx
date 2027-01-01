import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { failureText } from '@/api/errors';
import type { Environment, Service } from '@/api/types';
import { Button } from '@/components/ui/button';
import { TextButton } from '@/components/ui/text-link';
import { AllowedNetworksDialog } from './allowed-networks-dialog';
import { allowedNetworksQuery } from './queries';

/** Enough for most services. An allowlist of an office can have a hundred. */
const SHOWN = 5;

interface AllowedNetworksProps {
  service: Service;
  environment: Environment;
  /** Whether the service has a credential that works, so that a change can shut it out. */
  canSignIn: boolean;
}

/** From where the service may connect in one environment. */
export function AllowedNetworks({ service, environment, canSignIn }: AllowedNetworksProps) {
  const list = useQuery(allowedNetworksQuery(service.id, environment.id));
  const [isEditing, setEditing] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const networks = list.data?.networks ?? [];
  const shown = showsAll ? networks : networks.slice(0, SHOWN);
  const isLimited = networks.length > 0;
  return (
    <>
      {list.data && (
        <p className="text-muted">
          {isLimited
            ? 'The service can connect only from these IP addresses and ranges.'
            : 'Every network. The service can connect from any IP address.'}
        </p>
      )}
      {isLimited && (
        <ul aria-label={`Allowed networks for ${environment.name}`}>
          {shown.map(({ network, description }) => (
            <li key={network} className="break-words">
              <span className="font-mono text-xs">{network}</span>
              {description && <span className="text-muted"> {description}</span>}
            </li>
          ))}
        </ul>
      )}
      {networks.length > SHOWN && (
        <TextButton
          className="text-xs"
          aria-expanded={showsAll}
          onClick={() => setShowsAll(!showsAll)}
        >
          {showsAll ? 'Show fewer networks' : `Show all ${networks.length} networks`}
        </TextButton>
      )}
      {list.isLoadingError && <p className="text-danger">{failureText(list.error)}</p>}
      <Button
        disabled={!list.data}
        aria-label={`${isLimited ? 'Edit' : 'Limit'} networks for ${environment.name}`}
        onClick={() => setEditing(true)}
      >
        {isLimited ? 'Edit networks' : 'Limit networks'}
      </Button>
      {isEditing && list.data && (
        <AllowedNetworksDialog
          service={service}
          environment={environment}
          current={list.data}
          canSignIn={canSignIn}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
}
