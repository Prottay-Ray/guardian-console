import { useQuery } from '@tanstack/react-query';
import type { Service } from '@/api/types';
import { Panel } from '@/components/ui/page';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { environmentsQuery } from '@/features/environments';
import { EnvironmentCredentials } from './environment-credentials';
import { credentialsQuery } from './queries';

/** A service signs in to each environment on its own, so each one has its own credentials. */
export function CredentialsPanel({ service }: { service: Service }) {
  const credentials = useQuery(credentialsQuery(service.id));
  const environments = useQuery(environmentsQuery);
  const failed = [credentials, environments].find((query) => query.isLoadingError);
  const ofEnvironment = (id: number) =>
    credentials.data?.filter((it) => it.environmentId === id) ?? [];
  const shown = environments.data?.filter(
    (it) => it.status === 'ACTIVE' || ofEnvironment(it.id).length > 0,
  );
  return (
    <Panel>
      <div className="p-5">
        <h2 className="text-base">Connection to Guardian</h2>
        <p className="text-muted">
          {service.status === 'ACTIVE'
            ? 'The SDK of this service signs in with a credential. Each environment has its own, and can limit from which networks the service connects.'
            : 'Activate the service to generate or rotate credentials.'}
        </p>
      </div>
      {failed ? (
        <ErrorState
          error={failed.error}
          onRetry={() => void Promise.all([credentials.refetch(), environments.refetch()])}
        />
      ) : credentials.data && shown ? (
        shown.map((environment) => (
          <EnvironmentCredentials
            key={environment.id}
            service={service}
            environment={environment}
            credentials={ofEnvironment(environment.id)}
          />
        ))
      ) : (
        <LoadingRows rows={3} />
      )}
    </Panel>
  );
}
