import type { ReactNode } from 'react';
import { KeyRound, Network, type LucideIcon } from 'lucide-react';
import type { Credential, Environment, Service } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { useNow } from '@/lib/use-now';
import { AllowedNetworks } from './allowed-networks';
import { ConnectionState } from './connection-state';
import { canSignIn } from './credential-state';
import { EnvironmentCredential } from './environment-credential';

interface EnvironmentCardProps {
  service: Service;
  environment: Environment;
  /** `null` for members, who may not see them. */
  credentials: Credential[] | null;
}

/** Everything about the connection of a service to one environment. */
export function EnvironmentCard({ service, environment, credentials }: EnvironmentCardProps) {
  const now = useNow();
  return (
    <section
      aria-label={environment.name}
      className="overflow-hidden rounded-lg border border-line bg-surface shadow-raised"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3">
        <h2 className="text-base">{environment.name}</h2>
        {environment.status === 'INACTIVE' && <StatusBadge status="INACTIVE" />}
        <ConnectionState
          service={service}
          environment={environment}
          firstCredentialAt={credentials?.map((it) => it.createdAt).toSorted()[0]}
        />
      </div>
      <div className="grid divide-line max-lg:divide-y lg:grid-cols-2 lg:divide-x">
        <Block title="Credential" Icon={KeyRound}>
          {credentials ? (
            <EnvironmentCredential
              service={service}
              environment={environment}
              credentials={credentials}
            />
          ) : (
            <p className="text-muted">Only administrators can see, create and rotate it.</p>
          )}
        </Block>
        <Block title="Allowed networks" Icon={Network}>
          {credentials ? (
            <AllowedNetworks
              service={service}
              environment={environment}
              canSignIn={credentials.some((it) => canSignIn(it, now))}
            />
          ) : (
            <p className="text-muted">
              Only administrators can see and limit the IP addresses that may connect.
            </p>
          )}
        </Block>
      </div>
    </section>
  );
}

function Block({
  title,
  Icon,
  children,
}: {
  title: string;
  Icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 gap-3 p-5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-hover text-muted">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        <h3 className="-mb-2 font-medium">{title}</h3>
        {children}
      </div>
    </div>
  );
}
