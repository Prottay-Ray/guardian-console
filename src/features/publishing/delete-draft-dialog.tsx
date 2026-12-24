import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { flowsApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import type { FlowVersion } from '@/api/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { forgetFlow, refreshFlows } from '@/features/flows';

interface DeleteDraftDialogProps {
  version: FlowVersion;
  /** The server deletes a flow together with its only version. */
  isOnlyVersion: boolean;
  onClose: () => void;
}

export function DeleteDraftDialog({ version, isOnlyVersion, onClose }: DeleteDraftDialogProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { flowId } = version;
  const remove = useMutation({
    mutationFn: () => flowsApi.deleteDraft(flowId, version.id),
    onSuccess: async () => {
      toast.success(isOnlyVersion ? 'Flow deleted' : `Version ${version.version} deleted`);
      if (isOnlyVersion) {
        await navigate({ to: '/flows' });
        forgetFlow(queryClient, flowId);
      } else {
        await navigate({ to: '/flows/$flowId', params: { flowId } });
        onClose();
      }
      await refreshFlows(queryClient);
    },
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={isOnlyVersion ? 'Delete this flow?' : `Delete draft version ${version.version}?`}
      confirmLabel={isOnlyVersion ? 'Delete flow' : 'Delete draft'}
      tone="danger"
      pending={remove.isPending}
      error={
        hasCode(remove.error, 'VERSION_NOT_DRAFT')
          ? 'This version was finalized in the meantime, so it can no longer be deleted.'
          : failureText(remove.error)
      }
      onConfirm={() => remove.mutate()}
    >
      <p>
        {isOnlyVersion
          ? 'This draft is the only version, so the whole flow is deleted with it.'
          : 'All changes in this draft are lost. Other versions stay as they are.'}
      </p>
      <p>This cannot be undone.</p>
    </ConfirmDialog>
  );
}
