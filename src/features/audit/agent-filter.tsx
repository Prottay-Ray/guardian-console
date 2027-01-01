import { useQuery } from '@tanstack/react-query';
import { Bot } from 'lucide-react';
import type { AuditEvent } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { EmptyState } from '@/components/ui/states';
import { TextButton } from '@/components/ui/text-link';
import { agentTokenQuery } from '@/features/agent-tokens';

interface AgentFilterProps {
  /** The ID of its token. */
  agent: number;
  /** They know its name, also when the token is gone. */
  events: readonly AuditEvent[] | undefined;
  onClear: () => void;
}

/** Says that the list is only about one coding agent. The list of tokens leads here. */
export function AgentFilter({ agent, events, onClear }: AgentFilterProps) {
  const token = useQuery(agentTokenQuery(agent)).data;
  const name = token?.name ?? events?.find((it) => it.agentTokenId === agent)?.agentName;
  const hasEntries = events !== undefined && events.length > 0;
  return (
    <p className="break-words">
      Only what the coding agent {name ?? `with token ${agent}`} changed.{' '}
      <TextButton onClick={onClear}>Show all</TextButton>
      {hasEntries && (
        <span className="block text-xs text-muted">
          <OnlyChanges /> <LastUsed agent={agent} />
        </span>
      )}
    </p>
  );
}

/** An agent that only reads leaves no entry, which would otherwise look like a mistake. */
export function NoChangesByAgent({ agent }: { agent: number }) {
  const token = useQuery(agentTokenQuery(agent)).data;
  return (
    <EmptyState title={`${token?.name ?? 'This agent'} has not changed anything yet`} icon={Bot}>
      <OnlyChanges /> <LastUsed agent={agent} />
    </EmptyState>
  );
}

const OnlyChanges = () =>
  'The audit log records changes. That an agent reads or checks flows is not recorded.';

function LastUsed({ agent }: { agent: number }) {
  const token = useQuery(agentTokenQuery(agent)).data;
  if (!token) {
    return null;
  }
  return token.lastUsedAt === null ? (
    'It was never used.'
  ) : (
    <>
      It was last used <DateTime at={token.lastUsedAt} />.
    </>
  );
}
