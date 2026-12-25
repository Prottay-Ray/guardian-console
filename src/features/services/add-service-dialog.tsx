import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { projectsApi, servicesApi } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { Project, Service } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import { projectsQuery, refreshProjects } from '@/features/projects';
import { showFieldErrors } from '@/lib/form-errors';
import { refreshServices } from './queries';
import { newServiceSchema } from './service-form';

interface AddServiceDialogProps {
  /** The project that needs the service. Without it, the dialog asks for one. */
  project?: Project;
  onAdded?: (service: Service) => unknown;
  onClose: () => void;
}

/** A service that no project may use cannot be used at all, so both happen together. */
export function AddServiceDialog({ project, onAdded, onClose }: AddServiceDialogProps) {
  const queryClient = useQueryClient();
  const projects = useQuery(projectsQuery).data ?? [];
  /** `undefined` until someone chooses, and `null` for no project. */
  const [chosenId, setChosenId] = useState<number | null>();
  const [failure, setFailure] = useState<string | null>(null);
  const onlyId = projects.length === 1 ? projects[0]?.id : undefined;
  const projectId = project ? project.id : chosenId === undefined ? (onlyId ?? null) : chosenId;
  const form = useForm({
    resolver: zodResolver(newServiceSchema),
    defaultValues: { name: '', description: '' },
  });
  const create = useMutation({
    mutationFn: async (values: { name: string; description: string }) => {
      const service = await servicesApi.create(values);
      if (projectId !== null) {
        try {
          await projectsApi.assignService(projectId, service.id);
        } catch (error) {
          // The service exists by now, so trying again here would only complain about its name.
          toast.error(`${service.name} was added, but not to the project. ${failureText(error)}`);
        }
      }
      return service;
    },
    onMutate: () => setFailure(null),
    onError: (error) => setFailure(showFieldErrors(form, error)),
    onSuccess: async (service) => {
      await Promise.all([refreshServices(queryClient), refreshProjects(queryClient)]);
      await onAdded?.(service);
      onClose();
    },
  });
  const { errors } = form.formState;
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Add a service"
      description={
        project
          ? `Flows in ${project.name} can use it at once.`
          : 'A backend application whose requests Guardian checks.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="add-service" variant="primary" pending={create.isPending}>
            Add service
          </Button>
        </>
      }
    >
      <form
        id="add-service"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => create.mutate(values))}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <Field
          label="Name"
          hint="The SDK uses this name, and it cannot be changed later."
          error={errors.name?.message}
        >
          {(control) => (
            <Input
              {...control}
              autoComplete="off"
              spellCheck={false}
              placeholder="payment-service"
              {...form.register('name')}
            />
          )}
        </Field>
        <Field label="Description (optional)" error={errors.description?.message}>
          {(control) => <Textarea {...control} {...form.register('description')} />}
        </Field>
        {!project && (
          <Field
            label="Project"
            hint="Its flows can use the service. More projects can be added on their pages."
          >
            {(control) => (
              <Select
                {...control}
                value={projectId}
                options={[
                  ...projects.map(({ id, name }) => ({ value: id, label: name })),
                  { value: null, label: 'No project yet' },
                ]}
                onChange={setChosenId}
              />
            )}
          </Field>
        )}
      </form>
    </Dialog>
  );
}
