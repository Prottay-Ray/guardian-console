import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { agentConnectionsApi } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { AgentConnection, AgentConnectionAnswer, Project } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useMe } from '@/features/auth';
import { showFieldErrors } from '@/lib/form-errors';
import { formatDateTime } from '@/lib/format';
import { leaveFor } from './leave-for';
import { TokenFields, useTokenForm } from './token-fields';
import { toRequest, type TokenValues } from './token-form';

interface ConnectionRequestProps {
  requestId: string;
  connection: AgentConnection;
  projects: Project[];
  /** The server did not take the answer, perhaps because the request has ended. */
  onRefused: () => void;
}

/** What a program asks for, and the decision about it. */
export function ConnectionRequest(props: ConnectionRequestProps) {
  const { requestId, connection, projects, onRefused } = props;
  const form = useTokenForm(projects, connection.clientName ?? '');
  const [failure, setFailure] = useState<string | null>(null);
  const [hasLeft, setLeft] = useState(false);
  const answer = useMutation({
    // The address has a code for the program, so it goes nowhere but to the browser.
    mutationFn: async (send: () => Promise<AgentConnectionAnswer>) =>
      leaveFor((await send()).redirectTo),
    gcTime: 0,
    onMutate: () => setFailure(null),
    onSuccess: (isLeaving) =>
      isLeaving
        ? setLeft(true)
        : setFailure(
            'Guardian cannot send you back to this program. Connect it with a token instead.',
          ),
    onError: (error) => {
      setFailure(
        hasCode(error, 'NETWORK')
          ? 'The connection broke, so Guardian may have your answer already. Look into the program. If it is not connected, start again there.'
          : showFieldErrors(form, error),
      );
      // Not found is a project that was deleted, or the request itself. Only asking again tells.
      if (hasCode(error, 'NOT_FOUND', 'CONFLICT')) {
        onRefused();
      }
    },
  });
  if (hasLeft) {
    return (
      <p role="status">
        Going back to the program. You can close this page when the program says that it is
        connected.
      </p>
    );
  }
  const allow = (values: TokenValues) =>
    answer.mutate(() =>
      agentConnectionsApi.approve(
        requestId,
        toRequest({ ...values, readOnly: values.readOnly || connection.readOnly }),
      ),
    );
  return (
    <form noValidate className="flex flex-col gap-5" onSubmit={form.handleSubmit(allow)}>
      <WhoAsks connection={connection} />
      <TokenFields form={form} projects={projects} onlyReads={connection.readOnly} />
      <p className="text-muted">
        It can never change Production or another protected environment, accounts, access or
        credentials, and never delete anything.
      </p>
      {failure && <Notice tone="danger">{failure}</Notice>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          disabled={answer.isPending}
          onClick={() => answer.mutate(() => agentConnectionsApi.deny(requestId))}
        >
          Do not allow
        </Button>
        <Button type="submit" variant="primary" pending={answer.isPending}>
          Allow
        </Button>
      </div>
      <p className="text-xs text-muted">
        You can answer until {formatDateTime(connection.expiresAt)}. Nothing happens if you close
        this page.
      </p>
    </form>
  );
}

/** The name comes from the program itself, so nothing here may sound as if Guardian knew it. */
function WhoAsks({ connection }: { connection: AgentConnection }) {
  const { clientName, clientHost, returnsTo, returnsToOwnComputer } = connection;
  const me = useMe();
  return (
    <>
      <div className="flex flex-col gap-1">
        <p>
          {clientName === null ? (
            'A program without a name'
          ) : (
            <>
              A program that calls itself{' '}
              <bdi className="font-medium wrap-anywhere">“{clientName}”</bdi>
            </>
          )}{' '}
          wants to work in Guardian for you.{clientName !== null && ' Nobody has checked the name.'}
          {clientHost !== null && (
            <>
              {' '}
              It is described by <span className="font-medium break-all">{clientHost}</span>.
            </>
          )}
        </p>
        <p>
          You are signed in as <span className="font-medium wrap-anywhere">{me.displayName}</span>{' '}
          <span className="wrap-anywhere text-muted">({me.email})</span>.
        </p>
      </div>
      <Notice tone="warning">
        The access goes to{' '}
        {returnsToOwnComputer ? (
          <b className="font-medium">a program on this computer</b>
        ) : (
          <b className="font-medium break-all">{returnsTo}</b>
        )}
        . Only go on if you have just started this yourself
        {!returnsToOwnComputer && ', and know this address'}.
      </Notice>
    </>
  );
}
