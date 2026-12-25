import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { hasAccess } from '@/api/access';
import { failureText } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { projectQuery } from '@/features/projects';
import { useAssignService } from '@/features/services';
import { useEditor, useEditorState } from '../editor-context';

/** Fixes the project instead of the flow, so only its managers can do it. */
export function AssignServiceFix({ serviceId }: { serviceId: number }) {
  const editor = useEditor();
  const projectId = useEditorState((state) => state.projectId);
  const project = useQuery(projectQuery(projectId));
  const assign = useAssignService(projectId);
  // Someone who only has the flow gets no project here.
  if (!project.data || !hasAccess(project.data, 'MANAGER')) {
    return project.isPending ? null : (
      <span className="shrink-0 text-xs text-muted">A manager of the project can assign it</span>
    );
  }
  const { name } = project.data;
  return (
    <Button
      size="sm"
      pending={assign.isPending}
      onClick={() =>
        assign.mutate(serviceId, {
          onSuccess: () => editor.checkAgain(),
          onError: (error) => toast.error(failureText(error)),
        })
      }
    >
      Assign the service to {name}
    </Button>
  );
}
