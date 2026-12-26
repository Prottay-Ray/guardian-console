import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { failureText } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { useIsAdmin } from '@/features/auth';
import { projectQuery } from '@/features/projects';
import { useAssignService } from '@/features/services';
import { useEditor, useEditorState } from '../editor-context';

/** Fixes the project instead of the flow, so only administrators can do it. */
export function AssignServiceFix({ serviceId }: { serviceId: number }) {
  const editor = useEditor();
  const isAdmin = useIsAdmin();
  const projectId = useEditorState((state) => state.projectId);
  const project = useQuery(projectQuery(projectId));
  const assign = useAssignService(projectId);
  if (!isAdmin) {
    return <span className="shrink-0 text-xs text-muted">An administrator can assign it</span>;
  }
  if (!project.data) {
    return null;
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
