import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { agentTokensApi } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { AgentToken } from '@/api/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useMe } from '@/features/auth';
import { refreshAgentTokens } from './queries';

export function RevokeDialog({ token, onClose }: { token: AgentToken; onClose: () => void }) {
  const isOwn = useMe().id === token.userId;
  const queryClient = useQueryClient();
  const revoke = useMutation({
    mutationFn: () => agentTokensApi.revoke(token.id),
    onSuccess: async () => {
      await refreshAgentTokens(queryClient);
      onClose();
      toast.success(`${token.name} revoked`);
    },
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={`Revoke ${token.name}?`}
      confirmLabel="Revoke"
      tone="danger"
      pending={revoke.isPending}
      error={failureText(revoke.error)}
      onConfirm={() => revoke.mutate()}
    >
      <p>
        {isOwn ? 'Your agent' : `The agent of ${token.userName}`} loses its access to Guardian at
        once. What it saved and published stays.
      </p>
      <p>
        This cannot be undone. To connect the agent again,{' '}
        {token.browserSignIn ? 'let it sign in once more' : 'create a new token'}.
      </p>
    </ConfirmDialog>
  );
}
