import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { failureText } from '@/api/errors';
import type { Project } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import { useIsAdmin } from '@/features/auth';
import { AddServiceDialog } from './add-service-dialog';
import { assignedServicesQuery, useAssignService } from './assignment';
import { servicesQuery } from './queries';

interface AssignServiceDialogProps {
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

/** Lets the flows of a project use a service, also one that Guardian does not know yet. */
export function AssignServiceDialog({ project, onClose }: AssignServiceDialogProps) {
  const isAdmin = useIsAdmin();
  const { others, existsNone, error } = useOtherServices(project.id);
  const [chosen, setChosen] = useState<number | null>(null);
  const [isAdding, setAdding] = useState(false);
  const assign = useAssignService(project.id);
  const hasNothingToChoose = others?.length === 0;
  if (isAdding || (isAdmin && existsNone)) {
    return <AddServiceDialog project={project} onClose={onClose} />;
  }
  const failure = failureText(assign.error ?? error);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Assign a service"
      description={`Flows in ${project.name} can use it at once.`}
      footer={
        <>
          {isAdmin && (
            <Button
              variant={hasNothingToChoose ? 'primary' : 'ghost'}
              className={hasNothingToChoose ? 'order-last' : 'mr-auto'}
              onClick={() => setAdding(true)}
            >
              Add a new service
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          {!hasNothingToChoose && (
            <Button
              variant="primary"
              disabled={chosen === null}
              pending={assign.isPending}
              onClick={() => chosen !== null && assign.mutate(chosen, { onSuccess: onClose })}
            >
              Assign
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {failure && <Notice tone="danger">{failure}</Notice>}
        {hasNothingToChoose ? (
          <Notice>
            {existsNone ? 'There is no service yet.' : 'It has every service already.'}
            {!isAdmin && ' An administrator can add one.'}
          </Notice>
        ) : (
          <Field label="Service">
            {(control) => (
              <Select
                {...control}
                value={chosen}
                options={(others ?? []).map((service) => ({
                  value: service.id,
                  label: service.name,
                  note: service.status === 'INACTIVE' ? 'inactive' : undefined,
                }))}
                placeholder={others ? 'Choose a service' : 'Loading…'}
                onChange={setChosen}
              />
            )}
          </Field>
        )}
      </div>
    </Dialog>
  );
}
