import { useQuery } from '@tanstack/react-query';
import type { Service } from '@/api/types';
import { SettingsSection } from '@/components/ui/page';
import { environmentsQuery } from '@/features/environments';
import { ConnectionState } from './connection-state';

/** Where a service is connected, for people who may not see its credentials. */
export function ConnectionsPanel({ service }: { service: Service }) {
  const environments = useQuery(environmentsQuery).data ?? [];
  return (
    <SettingsSection
      title="Connection to Guardian"
      hint="Whether instances of this service run and reach Guardian."
    >
      <ul className="flex flex-col gap-3">
        {environments
          .filter((it) => it.status === 'ACTIVE')
          .map((environment) => (
            <li key={environment.id}>
              <h3>{environment.name}</h3>
              <ConnectionState service={service} environment={environment} />
            </li>
          ))}
      </ul>
    </SettingsSection>
  );
}
