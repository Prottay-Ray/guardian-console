import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { hasAccess } from '@/api/access';
import type { NamedThing } from '@/api/endpoints';
import { DetailsFields, detailsSchema } from '@/components/details-form';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import { projectsQuery } from '@/features/projects';
import { showFieldErrors } from '@/lib/form-errors';
import { useOpenEditor } from './use-open-editor';

interface NewFlowDialogProps {
  /** The one to begin with, when the user may add flows to it. */
  projectId?: number | undefined;
  onClose: () => void;
}

export function NewFlowDialog({ projectId, onClose }: NewFlowDialogProps) {
  const projects = (useQuery(projectsQuery).data ?? []).filter((it) => hasAccess(it, 'EDITOR'));
  const [chosenId, setChosenId] = useState(projectId);
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<NamedThing, unknown, NamedThing>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { name: '', description: '' },
  });
  const open = useOpenEditor({ onError: (error) => setFailure(showFieldErrors(form, error)) });
  const project =
    projects.length === 1 ? projects[0] : projects.find((project) => project.id === chosenId);
  const misses = form.formState.isSubmitted && !project;
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="New flow"
      description="A flow describes the requests that belong together and the order they must come in."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="new-flow" variant="primary" pending={open.isPending}>
            Start building
          </Button>
        </>
      }
    >
      <form
        id="new-flow"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => {
          setFailure(null);
          if (project) {
            open.mutate({ ...values, projectId: project.id });
          }
        })}
      >
        {failure && <Notice tone="danger">{failure}</Notice>}
        <DetailsFields form={form} placeholder="Booking checkout" />
        <Field
          label="Project"
          hint="It decides who has access to the flow, and which services it can use."
          error={misses && 'Choose a project'}
        >
          {(control) => (
            <Select
              {...control}
              value={project?.id}
              options={projects.map(({ id, name }) => ({ value: id, label: name }))}
              placeholder="Choose a project"
              onChange={setChosenId}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}
