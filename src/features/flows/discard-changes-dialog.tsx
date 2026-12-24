import { useMutation, useQueryClient } from '@tanstack/react-query';
import { failureText } from '@/api/errors';
import type { EditorSessionSummary } from '@/api/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { discardSession, removeOpenSession } from './open-sessions';

export function DiscardChangesDialog({
  session,
  flowName,
  onClose,
}: {
  session: EditorSessionSummary;
  flowName: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const discard = useMutation({
    mutationFn: () => discardSession(session.id),
    onSuccess: () => {
      onClose();
      return removeOpenSession(queryClient, session.id);
    },
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title="Discard your changes?"
      confirmLabel="Discard changes"
      tone="danger"
      pending={discard.isPending}
      error={failureText(discard.error)}
      onConfirm={() => discard.mutate()}
    >
      <p>
        {session.flowId === null
          ? `${flowName} was never saved as a draft, so all of it is lost.`
          : session.stale
            ? `Everything you changed in ${flowName} in that editing session is lost.`
            : `Everything you changed in ${flowName} since the last saved draft is lost.`}
      </p>
    </ConfirmDialog>
  );
}
