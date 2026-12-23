import { useMutation } from '@tanstack/react-query';
import { editorApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useMe } from '@/features/auth';
import { forgetSession, type OpenSession } from './open-sessions';

export function DiscardChangesDialog({
  session,
  onClose,
}: {
  session: OpenSession;
  onClose: () => void;
}) {
  const me = useMe();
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
      forgetSession(me.id, session.id);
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
          ? `${session.flowName} was never saved as a draft, so all of it is lost.`
          : `Everything you changed in ${session.flowName} since the last saved draft is lost.`}
      </p>
    </ConfirmDialog>
  );
}
