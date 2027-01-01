import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { failureText } from '@/api/errors';
import type { Project } from '@/api/types';
import { Button } from '@/components/ui/button';
import { CheckList } from '@/components/ui/check-list';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { LoadingRows } from '@/components/ui/states';
import { plural } from '@/lib/format';
import { AddServiceDialog } from './add-service-dialog';
import { assignedServicesQuery, useAssignServices } from './assignment';
import { servicesQuery } from './queries';

interface AssignServicesDialogProps {
  project: Project;
  onClose: () => void;
}

/** The services that a project does not have yet. */
function useOtherServices(projectId: number) {
  const services = useQuery(servicesQuery);
  const assigned = useQuery(assignedServicesQuery(projectId));
  const taken = assigned.data?.map((it) => it.serviceId);
  return {
    others: taken && services.data?.filter((service) => !taken.includes(service.id)),
    existsNone: services.data?.length === 0,
    error: services.error ?? assigned.error,
  };
}

/**
 * Lets the flows of a project use services, also one that Guardian does not know yet. Only for
 * administrators.
 */
export function AssignServicesDialog({ project, onClose }: AssignServicesDialogProps) {
  const { others, existsNone, error } = useOtherServices(project.id);
  const [marked, setMarked] = useState<number[]>([]);
  // After a cancelled confirmation, some may be assigned already.
  const chosen = marked.filter((id) => others?.some((it) => it.id === id));
  const [result, setResult] = useState<PartlyAssigned | null>(null);
  const [isAdding, setAdding] = useState(false);
  const assign = useAssignServices(project.id);
  const hasNothingToChoose = others?.length === 0;
  if (isAdding || existsNone) {
    return <AddServiceDialog project={project} onClose={onClose} />;
  }
  const nameOf = (id: number) => others?.find((it) => it.id === id)?.name ?? `Service ${id}`;
  const send = () =>
    assign.mutate(chosen, {
      onSuccess: (failures) => {
        if (failures.length === 0) {
          toast.success(`${plural(chosen.length, 'service')} assigned to ${project.name}`);
          onClose();
          return;
        }
        // Only these stay chosen, so that the same button tries them again.
        setMarked(failures.map(({ serviceId }) => serviceId));
        setResult({
          assigned: chosen.length - failures.length,
          failed: failures.map((it) => ({
            name: nameOf(it.serviceId),
            reason: failureText(it.error),
          })),
        });
      },
    });
  const failure = failureText(assign.error ?? error);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Assign services"
      description={`Flows in ${project.name} can use them at once.`}
      footer={
        <>
          <Button
            variant={hasNothingToChoose ? 'primary' : 'ghost'}
            className={hasNothingToChoose ? 'order-last' : 'mr-auto'}
            onClick={() => setAdding(true)}
          >
            Add a new service
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          {!hasNothingToChoose && (
            <Button
              variant="primary"
              disabled={chosen.length === 0}
              pending={assign.isPending}
              onClick={send}
            >
              {chosen.length === 0 ? 'Assign' : `Assign ${plural(chosen.length, 'service')}`}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {failure && <Notice tone="danger">{failure}</Notice>}
        {result && !assign.isPending && <NotAssigned {...result} />}
        {hasNothingToChoose ? (
          <Notice>It has every service already.</Notice>
        ) : others ? (
          <CheckList
            label="Services"
            searchLabel="Search services"
            items={others.map(({ id, name, status }) => ({
              id,
              name,
              hint: status === 'INACTIVE' && 'Inactive, so it cannot connect to Guardian',
            }))}
            chosen={chosen}
            onChange={setMarked}
          />
        ) : (
          !error && <LoadingRows rows={3} />
        )}
      </div>
    </Dialog>
  );
}

/** What is left after some requests failed. */
interface PartlyAssigned {
  assigned: number;
  failed: { name: string; reason: string | null }[];
}

function NotAssigned({ assigned, failed }: PartlyAssigned) {
  return (
    <Notice tone="danger">
      {assigned > 0 && `${plural(assigned, 'service')} assigned. `}
      {plural(failed.length, 'service')} could not be assigned:
      <ul className="mt-1 list-disc pl-4">
        {failed.map(({ name, reason }) => (
          <li key={name} className="wrap-anywhere">
            {name}: {reason}
          </li>
        ))}
      </ul>
    </Notice>
  );
}
