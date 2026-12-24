import { Link } from '@tanstack/react-router';
import { toast } from 'sonner';
import { failureText } from '@/api/errors';
import type { EditorSessionSummary, Flow, FlowVersion } from '@/api/types';
import { Button } from '@/components/ui/button';
import { useOpenEditor } from '@/features/flows';

interface EditButtonProps {
  flow: Flow;
  newest: FlowVersion | undefined;
  /** The session to continue. */
  current: EditorSessionSummary | null;
  /** Until the open sessions are known, a new one could leave changes behind. */
  isLoading: boolean;
}

/** One clear next step: continue, change the draft, or start a new version. */
export function EditButton({ flow, newest, current, isLoading }: EditButtonProps) {
  const openEditor = useOpenEditor({ onError: (error) => toast.error(failureText(error)) });
  if (current) {
    return (
      <Button variant="primary" asChild>
        <Link to="/editor/$sessionId" params={{ sessionId: current.id }}>
          Continue editing
        </Link>
      </Button>
    );
  }
  return (
    <Button
      variant="primary"
      pending={isLoading || openEditor.isPending}
      onClick={() => openEditor.mutate({ flowId: flow.id })}
    >
      {newest?.status === 'DRAFT' ? `Edit version ${newest.version}` : 'New version'}
    </Button>
  );
}
