import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { agentTokensApi } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { IssuedAgentToken, NewAgentToken } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { showFieldErrors } from '@/lib/form-errors';
import { refreshAgentTokens } from './queries';
import { reachProblem } from './reach';
import { TokenFields, useTokenForm } from './token-fields';
import { toRequest, type TokenValues } from './token-form';
import { CHOICE_IS_GONE, useReach, type ReachChoiceState } from './use-reach';

interface CreateDialogProps {
  onClose: () => void;
  /** The secret is in here, so it must only be kept in the state of a component. */
  onCreated: (issued: IssuedAgentToken) => void;
}

export function CreateDialog({ onClose, onCreated }: CreateDialogProps) {
  const { choice, failed, reload } = useReach();
  const problem = choice && reachProblem(choice.reach);
  const problemId = useId();
  const [isPending, setPending] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title="Create an agent token"
      description="Use one token for each agent, so that the history says which one did what."
      className="max-w-3xl"
      footer={
        <>
          {problem && (
            <p id={problemId} className="w-full self-center text-muted sm:mr-auto sm:w-auto">
              {problem}
            </p>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            form="create-token"
            variant="primary"
            disabled={!choice}
            blockedBy={problem ? problemId : undefined}
            pending={isPending}
          >
            Create token
          </Button>
        </>
      }
    >
      {choice ? (
        <TokenForm
          choice={choice}
          onPending={setPending}
          onCreated={onCreated}
          onNotFound={() => void reload()}
        />
      ) : failed ? (
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      ) : (
        <LoadingRows />
      )}
    </Dialog>
  );
}

interface TokenFormProps {
  choice: ReachChoiceState;
  onPending: (isPending: boolean) => void;
  onCreated: (issued: IssuedAgentToken) => void;
  /** Something that was chosen does not exist any more. */
  onNotFound: () => void;
}

function TokenForm({ choice, onPending, onCreated, onNotFound }: TokenFormProps) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useTokenForm();
  const create = useMutation({
    mutationFn: (token: NewAgentToken) => agentTokensApi.create(token),
    // The answer has the secret.
    gcTime: 0,
    onMutate: () => {
      setFailure(null);
      onPending(true);
    },
    onError: (error) => {
      if (hasCode(error, 'NOT_FOUND')) {
        setFailure(CHOICE_IS_GONE);
        onNotFound();
        return;
      }
      setFailure(
        hasCode(error, 'NETWORK')
          ? 'The connection broke, so the token may be lost. If the list shows a new one, revoke it and create another one.'
          : showFieldErrors(form, error),
      );
    },
    onSuccess: (issued) => {
      create.reset();
      onCreated(issued);
    },
    onSettled: () => {
      onPending(false);
      return refreshAgentTokens(queryClient);
    },
  });
  const submit = (values: TokenValues) => {
    const token = toRequest(values, choice.reach);
    if (token) {
      create.mutate(token);
    }
  };
  return (
    <form
      id="create-token"
      noValidate
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit(submit)}
    >
      {failure && <Notice tone="danger">{failure}</Notice>}
      <TokenFields form={form} choice={choice} />
    </form>
  );
}
