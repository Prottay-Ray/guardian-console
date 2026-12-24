import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { projectsApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import type { Project } from '@/api/types';
import { DetailsForm } from '@/components/details-form';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SettingsSection } from '@/components/ui/page';
import { refreshFlows } from '@/features/flows';
import { forgetProject, refreshProjects } from '@/features/projects';

export function ProjectSettings({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  return (
    <div className="flex flex-col gap-5">
      <SettingsSection title="Details" hint="Everyone in the project sees these.">
        <DetailsForm
          value={project}
          save={async (changes) => {
            await projectsApi.update(project.id, changes);
            // Flows show the name of their project.
            await Promise.all([refreshProjects(queryClient), refreshFlows(queryClient)]);
          }}
          savedText="Project saved"
        />
      </SettingsSection>
      <DeleteSection project={project} />
    </div>
  );
}

function DeleteSection({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isConfirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => projectsApi.remove(project.id),
    onSuccess: async () => {
      toast.success(`${project.name} deleted`);
      await navigate({ to: '/projects' });
      forgetProject(queryClient, project.id);
      await refreshProjects(queryClient);
    },
  });
  return (
    <SettingsSection
      title="Delete this project"
      hint="Only possible without flows. Move them to another project first, also the archived ones."
    >
      <Button onClick={() => setConfirming(true)}>Delete project</Button>
      <ConfirmDialog
        open={isConfirming}
        onOpenChange={(open) => {
          remove.reset();
          setConfirming(open);
        }}
        title={`Delete ${project.name}?`}
        confirmLabel="Delete project"
        tone="danger"
        pending={remove.isPending}
        error={
          hasCode(remove.error, 'PROJECT_IN_USE')
            ? 'This project still has flows. Move them to another project first, also the archived ones.'
            : hasCode(remove.error, 'LAST_PROJECT')
              ? 'This is the only project, and Guardian needs at least one.'
              : failureText(remove.error)
        }
        onConfirm={() => remove.mutate()}
      >
        <p>Its people lose their access to it. This cannot be undone.</p>
      </ConfirmDialog>
    </SettingsSection>
  );
}
