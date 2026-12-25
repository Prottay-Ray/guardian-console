import type { Agent } from '@/api/types';
import { useActorName } from './session';

interface ActorNameProps {
  id: number | null;
  name: string | null;
  /** Set when a coding agent did it for this person. */
  agent: Agent | null;
}

/** Who did something. What an agent did names both, in the words of the audit log, and is never "You". */
export function ActorName({ id, name, agent }: ActorNameProps) {
  const actorName = useActorName();
  return agent === null ? (
    actorName(id, name)
  ) : (
    <>
      The coding agent <b className="font-medium">{agent.name}</b> of {name ?? 'an unknown user'}
    </>
  );
}
