import { useMutation, useQueryClient } from '@tanstack/react-query';
import { editorApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import type { EditorSessionSummary } from '@/api/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { removeOpenSession } from './open-sessions';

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
    mutationFn: async () => {
      try {
        await editorApi.discard(session.id);
      } catch (error) {
        // Already gone is what the user wanted.
        if (!hasCode(error, 'NOT_FOUND')) {
          throw error;
        }
      }
    },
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
      destructive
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
