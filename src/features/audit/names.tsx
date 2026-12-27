import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { AuditEvent } from '@/api/types';
import { textLink } from '@/components/ui/text-link';
import { allFlowsQuery } from '@/features/flows';
import { projectsQuery } from '@/features/projects';
import { servicesQuery } from '@/features/services';
import { inWords, known } from '@/lib/known';
import { valuesOf } from './changes';

/** Who did it, as the beginning of a sentence. Never "You", because entries are also copied. */
export function Actor({ event }: { event: AuditEvent }) {
  switch (event.actorType) {
    case 'SYSTEM':
      return isBySingleSignOn(event) ? 'Single sign-on' : 'Guardian';
    case 'UNKNOWN':
      return 'Someone';
    case 'AGENT':
      return (
        <>
          The coding agent{' '}
          <AgentLink owner={event.actorId} id={event.agentTokenId} name={event.agentName} /> of{' '}
          <Person id={event.actorId} name={event.actorName} />
        </>
      );
    default:
      return <Person id={event.actorId} name={event.actorName} />;
  }
}

/** Entries from before the server said it: only what single sign-on changed has an address. */
function isBySingleSignOn({ systemPart, objectType, address }: AuditEvent): boolean {
  return systemPart === null
    ? objectType === 'USER' && address !== null
    : systemPart === 'IDENTITY_PROVIDER';
}

export function AffectedUser({ event }: { event: AuditEvent }) {
  return <Person id={event.affectedUserId} name={event.affectedUserName} />;
}

export function isOwnAccount(event: AuditEvent): boolean {
  return event.actorId !== null && event.actorId === event.affectedUserId;
}

function Person({ id, name }: { id: number | null; name: string | null }) {
  if (id === null || name === null) {
    return 'an unknown user';
  }
  return (
    <Link to="/users" search={{ user: id }} className={textLink({ variant: 'title' })}>
      {name}
    </Link>
  );
}

const KINDS: Record<string, string> = {
  FLOW: 'flow',
  PROJECT: 'project',
  SERVICE: 'service',
  ENVIRONMENT: 'environment',
  AGENT_TOKEN: 'agent token',
};

/** What the entry is about, with its kind. It has a link while it still exists. */
export function Thing({ event }: { event: AuditEvent }) {
  const { objectType, objectId, objectName } = event;
  if (objectType === 'USER' || objectType === 'AUDIT_LOG') {
    return null;
  }
  const kind = known(KINDS, objectType) ?? inWords(objectType).toLowerCase();
  if (objectType === 'AGENT_TOKEN' && objectName !== null) {
    return (
      <>
        the {kind} <AgentLink owner={event.affectedUserId} id={objectId} name={objectName} />
      </>
    );
  }
  if (objectId !== null && objectName !== null && !event.objectDeleted) {
    return (
      <>
        the {kind} <ThingLink type={objectType} id={objectId} name={objectName} />
      </>
    );
  }
  const { before, after } = valuesOf(event, 'name');
  const name = objectName ?? before ?? after;
  return name === null ? (
    `a ${kind} that was deleted`
  ) : (
    <>
      the {kind} <b className="font-medium">{name}</b>
    </>
  );
}

function ThingLink({ type, id, name }: { type: string; id: number; name: string }) {
  const className = textLink({ variant: 'title' });
  switch (type) {
    case 'FLOW':
      return (
        <Link to="/flows/$flowId" params={{ flowId: id }} className={className}>
          {name}
        </Link>
      );
    case 'PROJECT':
      return (
        <Link to="/projects/$projectId" params={{ projectId: id }} className={className}>
          {name}
        </Link>
      );
    case 'SERVICE':
      return (
        <Link to="/services/$serviceId" params={{ serviceId: id }} className={className}>
          {name}
        </Link>
      );
    case 'ENVIRONMENT':
      return (
        <Link to="/environments" className={className}>
          {name}
        </Link>
      );
    // It has no page of its own.
    default:
      return <b className="font-medium">{name}</b>;
  }
}

interface AgentLinkProps {
  /** Whose agent it is. The list of tokens starts with the newest, so this shortens the way. */
  owner: number | null;
  id: number | null;
  name: string | null;
}

function AgentLink({ owner, id, name }: AgentLinkProps) {
  if (id === null) {
    return <b className="font-medium">{name}</b>;
  }
  return (
    <Link
      to="/agent-tokens"
      search={{ view: 'all', person: owner ?? undefined, token: id }}
      className={textLink({ variant: 'title' })}
    >
      {name}
    </Link>
  );
}

export function EnvironmentName({ event }: { event: AuditEvent }): ReactNode {
  return event.environmentName ?? 'an environment that was deleted';
}

/** For a service that is only named by its ID in the changes. */
export function ServiceName({ id }: { id: string | null }) {
  const name = useQuery(servicesQuery).data?.find((it) => String(it.id) === id)?.name;
  return name === undefined ? (
    `service ${id}`
  ) : (
    <>
      the service <ThingLink type="SERVICE" id={Number(id)} name={name} />
    </>
  );
}

export function ProjectNameOf({ id }: { id: string }) {
  const name = useQuery(projectsQuery).data?.find((it) => String(it.id) === id)?.name;
  return name === undefined ? (
    `Project ${id}`
  ) : (
    <ThingLink type="PROJECT" id={Number(id)} name={name} />
  );
}

export function FlowNameOf({ id }: { id: string }) {
  const name = useQuery(allFlowsQuery).data?.find((it) => String(it.id) === id)?.name;
  return name === undefined ? `Flow ${id}` : <ThingLink type="FLOW" id={Number(id)} name={name} />;
}
