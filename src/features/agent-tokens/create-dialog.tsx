import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { agentTokensApi } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { IssuedAgentToken, Project } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { projectsQuery } from '@/features/projects';
import { showFieldErrors } from '@/lib/form-errors';
import { refreshAgentTokens } from './queries';
import { TokenFields, useTokenForm } from './token-fields';
import { toRequest, type TokenValues } from './token-form';

interface CreateDialogProps {
  onClose: () => void;
  /** The secret is in here, so it must only be kept in the state of a component. */
  onCreated: (issued: IssuedAgentToken) => void;
}

export function CreateDialog({ onClose, onCreated }: CreateDialogProps) {
  const projects = useQuery(projectsQuery);
  const [isPending, setPending] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Create an agent token"
      description="Use one token for each agent, so that the history says which one did what."
      className="max-w-lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            form="create-token"
            variant="primary"
            disabled={!projects.data}
            pending={isPending}
          >
            Create token
          </Button>
        </>
      }
    >
      {projects.data ? (
        <TokenForm projects={projects.data} onPending={setPending} onCreated={onCreated} />
      ) : projects.isError ? (
        <ErrorState error={projects.error} onRetry={() => void projects.refetch()} />
      ) : (
        <LoadingRows />
      )}
    </Dialog>
  );
}

interface TokenFormProps {
  projects: Project[];
  onPending: (isPending: boolean) => void;
  onCreated: (issued: IssuedAgentToken) => void;
}

function TokenForm({ projects, onPending, onCreated }: TokenFormProps) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useTokenForm(projects);
  const create = useMutation({
    mutationFn: (values: TokenValues) => agentTokensApi.create(toRequest(values)),
    // The answer has the secret.
    gcTime: 0,
    onMutate: () => {
      setFailure(null);
      onPending(true);
    },
    onError: (error) =>
      setFailure(
        hasCode(error, 'NETWORK')
          ? 'The connection broke, so the token may be lost. If the list shows a new one, revoke it and create another one.'
          : showFieldErrors(form, error),
      ),
    onSuccess: (issued) => {
      create.reset();
      onCreated(issued);
    },
    onSettled: () => {
      onPending(false);
      return refreshAgentTokens(queryClient);
    },
  });
  return (
    <form
      id="create-token"
      noValidate
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit((valid) => create.mutate(valid))}
    >
      {failure && <Notice tone="danger">{failure}</Notice>}
      <TokenFields form={form} projects={projects} />
    </form>
  );
}
