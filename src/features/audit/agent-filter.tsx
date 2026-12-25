import type { AuditEvent } from '@/api/types';
import { TextButton } from '@/components/ui/text-link';

interface AgentFilterProps {
  /** The ID of its token. */
  agent: number | undefined;
  /** They know its name. */
  events: readonly AuditEvent[] | undefined;
  onClear: () => void;
}

/** Says that the list is only about one coding agent. The page of its token leads here. */
export function AgentFilter({ agent, events, onClear }: AgentFilterProps) {
  const name = events?.find((it) => it.agentTokenId === agent)?.agentName;
  return (
    agent !== undefined && (
      <p>
        Only what the coding agent {name ?? `with token ${agent}`} did.{' '}
        <TextButton onClick={onClear}>Show all</TextButton>
      </p>
    )
  );
}
