import { useInfiniteQuery } from '@tanstack/react-query';
import { CircleCheck, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import type { AgentToken, IssuedAgentToken } from '@/api/types';
import { CodeBlock } from '@/components/ui/code-block';
import { CopyField } from '@/components/ui/copy-field';
import { OneTimeDialog } from '@/components/ui/one-time-dialog';
import { Tabs } from '@/components/ui/tabs';
import { usePolling } from '@/lib/use-polling';
import { cn } from '@/lib/cn';
import {
  AGENT_KINDS,
  AGENT_LABELS,
  firstSentence,
  stepsFor,
  type AgentKind,
} from './connect-texts';
import { agentTokensQuery } from './queries';

const REFRESH_MS = 5000;

interface ConnectDialogProps {
  issued: IssuedAgentToken;
  /** The address for agents. */
  url: string;
  onClose: () => void;
}

/** Shows the secret of a new token once, with everything that it takes to use it. */
export function ConnectDialog({ issued: { token, secret }, url, onClose }: ConnectDialogProps) {
  const [kind, setKind] = useState<AgentKind>('claude-code');
  return (
    <OneTimeDialog
      title={`Connect ${token.name}`}
      description="The token is shown only now. If you lose it, revoke it and create another one."
      confirmation="I have connected my agent, or stored the token"
      className="max-w-2xl"
      onClose={onClose}
    >
      <CopyField label="Token" value={secret} />
      <Tabs
        label="Your coding agent"
        value={kind}
        onChange={setKind}
        tabs={AGENT_KINDS.map((value) => ({
          value,
          label: AGENT_LABELS[value],
          content: <Steps kind={value} url={url} />,
        }))}
      />
      <Connection token={token} />
      <section aria-label="First steps" className="flex flex-col gap-2">
        <h3>Then ask your agent, for example</h3>
        <CodeBlock label="First request" code={firstSentence(token.readOnly)} />
        <p className="text-xs text-muted">
          {token.readOnly
            ? 'It can find, explain and check flows. It cannot save anything.'
            : 'It can find, explain and check flows, save drafts, and publish, but not to a protected environment such as Production. It never has more access than you.'}
        </p>
      </section>
    </OneTimeDialog>
  );
}

function Steps({ kind, url }: { kind: AgentKind; url: string }) {
  return (
    <>
      <ol className="flex flex-col gap-4">
        {stepsFor(kind, url).map(({ text, label, code }, index) => (
          <li key={label} className="flex flex-col gap-1.5">
            <p>
              {index + 1}. {text}
            </p>
            <CodeBlock label={label} code={code} />
          </li>
        ))}
      </ol>
      {kind !== 'other' && (
        <p className="mt-3 text-xs text-muted">
          The commands are for zsh and bash, on macOS, Linux and WSL. They do not contain the token,
          so it does not stay in the history of your terminal.
        </p>
      )}
    </>
  );
}

/** Turns to "connected" by itself once the agent has used the token. */
function Connection({ token }: { token: AgentToken }) {
  const own = useInfiniteQuery({
    ...agentTokensQuery('own'),
    refetchInterval: usePolling(REFRESH_MS),
  });
  const current = own.data?.pages.flatMap(({ items }) => items).find(({ id }) => id === token.id);
  const isConnected = (current?.lastUsedAt ?? null) !== null;
  const Icon = isConnected ? CircleCheck : LoaderCircle;
  return (
    <p
      role="status"
      className={cn(
        'flex items-start gap-2 rounded-md px-3 py-2',
        isConnected ? 'bg-success-soft' : 'bg-hover',
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 size-4 shrink-0',
          isConnected ? 'text-success' : 'animate-spin text-muted',
        )}
        aria-hidden
      />
      {isConnected
        ? 'Connected. Your agent has reached Guardian with this token.'
        : 'Waiting for your agent to connect. This changes by itself.'}
    </p>
  );
}
