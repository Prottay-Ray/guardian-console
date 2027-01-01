import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Service } from '@/api/types';
import { Notice } from '@/components/ui/notice';
import { Panel } from '@/components/ui/page';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { useIsAdmin } from '@/features/auth';
import { environmentsQuery } from '@/features/environments';
import { EnvironmentCard } from './environment-card';
import { credentialsQuery } from './queries';

interface ConnectionPanelProps {
  service: Service;
  /** Leads to where the service can be activated. */
  settingsLink: ReactNode;
}

/** How a service signs in to each environment, and from where. */
export function ConnectionPanel({ service, settingsLink }: ConnectionPanelProps) {
  const isAdmin = useIsAdmin();
  const credentials = useQuery({ ...credentialsQuery(service.id), enabled: isAdmin });
  const environments = useQuery(environmentsQuery);
  const failed = [credentials, environments].find((query) => query.isLoadingError);
  const ofEnvironment = (id: number) =>
    credentials.data?.filter((it) => it.environmentId === id) ?? [];
  if (failed) {
    return (
      <Panel>
        <ErrorState
          error={failed.error}
          onRetry={() => void Promise.all([credentials.refetch(), environments.refetch()])}
        />
      </Panel>
    );
  }
  if (!environments.data || (isAdmin && !credentials.data)) {
    return (
      <Panel>
        <LoadingRows rows={3} />
      </Panel>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">
        The Guardian SDK in this service connects to each environment on its own, with a credential
        for that environment.
      </p>
      {isAdmin && service.status !== 'ACTIVE' && (
        <Notice tone="warning">
          This service is inactive, so it cannot connect. Activate it in {settingsLink} first.
        </Notice>
      )}
      {environments.data
        .filter((it) => it.status === 'ACTIVE' || ofEnvironment(it.id).length > 0)
        .map((environment) => (
          <EnvironmentCard
            key={environment.id}
            service={service}
            environment={environment}
            credentials={isAdmin ? ofEnvironment(environment.id) : null}
          />
        ))}
    </div>
  );
}
