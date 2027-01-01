import { useQuery } from '@tanstack/react-query';
import type { Environment, Service, ServiceInstance } from '@/api/types';
import { QueryPanel } from '@/components/query-panel';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { usePolling } from '@/lib/use-polling';
import { instancesQuery } from './queries';

const REFRESH_MS = 15_000;
/** Nobody reads more of them, and thousands of rows are slow. */
const SHOWN_INSTANCES = 100;

interface InstancesDialogProps {
  service: Service;
  environment: Environment;
  onClose: () => void;
}

/** Which copies of a service run, from where they connect and what they use. */
export function InstancesDialog({ service, environment, onClose }: InstancesDialogProps) {
  const instances = useQuery({
    ...instancesQuery(service.id, environment.id),
    refetchInterval: usePolling(REFRESH_MS),
  });
  return (
    <Dialog
      open
      onOpenChange={onClose}
      className="max-w-4xl"
      title={`Instances of ${service.name} in ${environment.name}`}
      description="Those that connected in the last hour, or else the latest one. An instance gets a new ID when it starts again, unless the service sets it."
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <QueryPanel query={instances}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No instances" />
          ) : (
            <InstanceTable instances={items} />
          )
        }
      </QueryPanel>
    </Dialog>
  );
}

function InstanceTable({ instances }: { instances: ServiceInstance[] }) {
  const more = instances.length - SHOWN_INSTANCES;
  return (
    <>
      <Table
        label="Instances"
        head={
          <>
            <Th>Instance</Th>
            <Th>Address</Th>
            <Th>Credential</Th>
            <Th>SDK</Th>
            <Th>Last seen</Th>
          </>
        }
      >
        {instances.slice(0, SHOWN_INSTANCES).map((instance) => (
          <Tr key={instance.id}>
            <Td label="Instance" className="font-mono text-xs break-all">
              {instance.id}
              {instance.audienceId && (
                <div className="font-sans text-muted">Audience {instance.audienceId}</div>
              )}
            </Td>
            <Td label="Address" className="font-mono text-xs break-all">
              {instance.address}
            </Td>
            <Td label="Credential">{instance.credentialId}</Td>
            <Td label="SDK">
              {instance.sdkName ? (
                `${instance.sdkName} ${instance.sdkVersion ?? ''}`
              ) : (
                <span className="text-muted">Unknown</span>
              )}
            </Td>
            <Td label="Last seen" className="@2xl:whitespace-nowrap">
              {instance.connected ? 'Connected now' : <DateTime at={instance.lastSeenAt} />}
            </Td>
          </Tr>
        ))}
      </Table>
      {more > 0 && <p className="border-t border-line px-5 py-3 text-muted">And {more} more</p>}
    </>
  );
}
