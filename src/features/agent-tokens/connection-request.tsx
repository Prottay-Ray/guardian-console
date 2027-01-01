import { useMutation } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { agentConnectionsApi } from '@/api/endpoints';
import { hasCode } from '@/api/errors';
import type { AgentConnection, AgentConnectionAnswer } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useMe } from '@/features/auth';
import { showFieldErrors } from '@/lib/form-errors';
import { leaveFor } from './leave-for';
import { reachProblem } from './reach';
import { TokenFields, useTokenForm } from './token-fields';
import { toRequest, type TokenValues } from './token-form';
import { CHOICE_IS_GONE, type ReachChoiceState } from './use-reach';

interface ConnectionRequestProps {
  requestId: string;
  connection: AgentConnection;
  choice: ReachChoiceState;
  /** The server did not take the answer, perhaps because the request has ended. */
  onRefused: () => void;
}

/** What a program asks for, and the decision about it. */
export function ConnectionRequest(props: ConnectionRequestProps) {
  const { requestId, connection, choice, onRefused } = props;
  const form = useTokenForm(connection.clientName ?? '');
  const [failure, setFailure] = useState<string | null>(null);
  const [hasLeft, setLeft] = useState(false);
  const problem = reachProblem(choice.reach);
  const problemId = useId();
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
          : hasCode(error, 'NOT_FOUND')
            ? CHOICE_IS_GONE
            : showFieldErrors(form, error),
      );
      // Not found is something that was chosen, or the request itself. Only asking again tells.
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
  const allow = (values: TokenValues) => {
    const readOnly = values.readOnly || connection.readOnly;
    const token = toRequest({ ...values, readOnly }, choice.reach);
    if (token) {
      answer.mutate(() => agentConnectionsApi.approve(requestId, token));
    }
  };
  return (
    <form
      noValidate
      className="flex flex-col gap-5 [&_:is(input,button)]:scroll-mb-32"
      onSubmit={form.handleSubmit(allow)}
    >
      <WhoAsks connection={connection} />
      <TokenFields form={form} choice={choice} onlyReads={connection.readOnly} />
      <p className="text-muted">
        It can never change Production or another protected environment, accounts, access or
        credentials, and never delete anything.
      </p>
      <p className="text-xs text-muted">
        You can answer until <DateTime at={connection.expiresAt} />. Nothing happens if you close
        this page.
      </p>
      <AnswerBar>
        {failure && (
          <Notice tone="danger" className="w-full">
            {failure}
          </Notice>
        )}
        {problem && (
          <p id={problemId} className="w-full text-muted sm:w-auto">
            {problem}
          </p>
        )}
        <Button
          size="lg"
          className="max-sm:flex-1"
          disabled={answer.isPending}
          onClick={() => answer.mutate(() => agentConnectionsApi.deny(requestId))}
        >
          Do not allow
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="max-sm:flex-1 sm:min-w-32"
          blockedBy={problem === null ? undefined : problemId}
          pending={answer.isPending}
        >
          Allow
        </Button>
      </AnswerBar>
    </form>
  );
}

/**
 * Stays at the bottom of the window, because the choice above can be long. A window that is very low or
 * zoomed in needs the space for the form.
 */
function AnswerBar({ children }: { children: ReactNode }) {
  return (
    <div className="bottom-0 z-10 -mx-6 -mb-6 flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-b-xl border-t border-line bg-surface px-6 py-4 sm:-mx-8 sm:-mb-8 sm:px-8 [@media(min-height:30rem)]:sticky">
      {children}
    </div>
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
