import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Plus, Server } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { hasAccess } from '@/api/access';
import { ApiError, failureText } from '@/api/errors';
import type { Project, ProjectService } from '@/api/types';
import { FlowsInUseList } from '@/components/flows-in-use';
import { QueryPanel } from '@/components/query-panel';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useActorName } from '@/features/auth';
import { AssignServiceDialog, assignedServicesQuery, useRemoveService } from '@/features/services';
import { formatDateTime } from '@/lib/format';

export function ProjectServices({ project }: { project: Project }) {
  const canManage = hasAccess(project, 'MANAGER');
  const services = useQuery(assignedServicesQuery(project.id));
  const [isAssigning, setAssigning] = useState(false);
  const [removing, setRemoving] = useState<ProjectService | null>(null);
  const assignButton = canManage && (
    <Button variant="primary" onClick={() => setAssigning(true)}>
      <Plus aria-hidden /> Assign a service
    </Button>
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <p className="min-w-0 flex-1 basis-64 text-muted">
          The stages of a flow can only use the services of its project.
        </p>
        {services.data?.length !== 0 && assignButton}
      </div>
      <QueryPanel query={services}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title="No services yet" icon={Server} action={assignButton}>
              {canManage
                ? 'Assign the services whose requests the flows of this project check.'
                : 'A manager of the project can assign the services that its flows check.'}
            </EmptyState>
          ) : (
            <AssignedTable services={items} onRemove={canManage ? setRemoving : undefined} />
          )
        }
      </QueryPanel>
      {isAssigning && <AssignServiceDialog project={project} onClose={() => setAssigning(false)} />}
      {removing && (
        <RemoveDialog project={project} service={removing} onClose={() => setRemoving(null)} />
      )}
    </div>
  );
}

interface AssignedTableProps {
  services: ProjectService[];
  onRemove: ((service: ProjectService) => void) | undefined;
}

function AssignedTable({ services, onRemove }: AssignedTableProps) {
  const actorName = useActorName();
  return (
    <Table
      label="Services"
      head={
        <>
          <Th>Name</Th>
          <Th>Assigned</Th>
          {onRemove && (
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          )}
        </>
      }
    >
      {services.map((service) => (
        <Tr key={service.serviceId}>
          <Td className="max-w-md min-w-44">
            <Link
              to="/services/$serviceId"
              params={{ serviceId: service.serviceId }}
              className={textLink({ variant: 'title' })}
            >
              {service.name}
            </Link>
            {service.status !== 'ACTIVE' && (
              <span className="ml-2">
                <StatusBadge status={service.status} />
              </span>
            )}
            {service.description && (
              <p className="line-clamp-2 break-words text-muted">{service.description}</p>
            )}
          </Td>
          <Td label="Assigned" className="@2xl:whitespace-nowrap">
            {formatDateTime(service.assignedAt)}
            <div className="text-xs text-muted">
              {actorName(service.assignedBy, service.assignedByName)}
            </div>
          </Td>
          {onRemove && (
            <Td className="text-right">
              <Button
                size="sm"
                aria-label={`Remove ${service.name}`}
                onClick={() => onRemove(service)}
              >
                Remove
              </Button>
            </Td>
          )}
        </Tr>
      ))}
    </Table>
  );
}

interface RemoveDialogProps {
  project: Project;
  service: ProjectService;
  onClose: () => void;
}

function RemoveDialog({ project, service, onClose }: RemoveDialogProps) {
  const remove = useRemoveService(project.id);
  const { error } = remove;
  const inUse = error instanceof ApiError ? error.flowsInUse : null;
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={`Remove ${service.name} from ${project.name}?`}
      confirmLabel="Remove"
      tone="danger"
      pending={remove.isPending}
      error={
        inUse ? (
          <FlowsInUseList {...inUse}>
            {inUse.flowCount === 1
              ? 'A flow of this project runs with this service. Publish a version without it, or switch the flow off first.'
              : `${inUse.flowCount} flows of this project run with this service. Publish versions without it, or switch the flows off first.`}
          </FlowsInUseList>
        ) : (
          failureText(error)
        )
      }
      onConfirm={() =>
        remove.mutate(service.serviceId, {
          onSuccess: () => {
            onClose();
            toast.success(`${service.name} removed`);
          },
        })
      }
    >
      <p>
        Flows of this project can no longer use it. Drafts that have it cannot be finalized until it
        is assigned again. The service itself stays.
      </p>
    </ConfirmDialog>
  );
}
