import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { failureText } from '@/api/errors';
import type { Environment, Service } from '@/api/types';
import { Button } from '@/components/ui/button';
import { AllowedNetworksDialog } from './allowed-networks-dialog';
import { allowedNetworksQuery } from './queries';

interface AllowedNetworksProps {
  service: Service;
  environment: Environment;
  /** Whether the service can sign in at the moment, so that a change can shut it out. */
  isConnected: boolean;
}

/** From where the service may connect in one environment. */
export function AllowedNetworks({ service, environment, isConnected }: AllowedNetworksProps) {
  const list = useQuery(allowedNetworksQuery(service.id, environment.id));
  const [isEditing, setEditing] = useState(false);
  const networks = list.data?.networks;
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 pb-4">
      <div className="min-w-0 flex-1">
        <h4 className="font-medium">Allowed networks</h4>
        {networks?.length === 0 && (
          <p className="text-muted">All. The service can connect from everywhere.</p>
        )}
        {networks && networks.length > 0 && (
          <ul>
            {networks.map(({ network, description }) => (
              <li key={network} className="break-words">
                <span className="font-mono text-xs">{network}</span>
                {description && <span className="text-muted"> {description}</span>}
              </li>
            ))}
          </ul>
        )}
        {list.isLoadingError && <p className="text-danger">{failureText(list.error)}</p>}
      </div>
      <Button
        size="sm"
        disabled={!list.data}
        aria-label={`Change allowed networks for ${environment.name}`}
        onClick={() => setEditing(true)}
      >
        Change
      </Button>
      {isEditing && list.data && (
        <AllowedNetworksDialog
          service={service}
          environment={environment}
          current={list.data}
          isConnected={isConnected}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
