import type { ReactNode } from 'react';
import { ACCESS_LABELS } from '@/api/access';
import type { AuditAction, AuditEvent } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { plural } from '@/lib/format';
import { inWords, known, textFor } from '@/lib/known';
import { onlyChange, valuesOf } from './changes';
import { Actor, AffectedUser, EnvironmentName, isOwnAccount, ServiceName, Thing } from './names';

/** What happened, in words that need no knowledge of Guardian. */
export function Sentence({ event }: { event: AuditEvent }) {
  return (known(SENTENCES, event.action) ?? unknownAction)(event);
}

/** Whether the sentence can say what happened. If not, the details have to say everything. */
export function hasSentence({ action }: AuditEvent): boolean {
  return known(SENTENCES, action) !== undefined;
}

type SentenceFor = (event: AuditEvent) => ReactNode;

const SENTENCES: Record<AuditAction, SentenceFor> = {
  SIGNED_IN: simple('signed in'),
  EMERGENCY_SIGNED_IN: simple('signed in with the password of an emergency account'),
  SIGN_IN_FAILED: (event) =>
    event.affectedUserId === null ? (
      'Someone failed to sign in with an email address that no user has'
    ) : (
      <>
        Someone failed to sign in as <AffectedUser event={event} />
      </>
    ),
  SIGNED_OUT: simple('signed out'),
  PASSWORD_CHECK_FAILED: simple('entered a wrong password when asked to confirm it'),
  PASSWORD_CHANGED: simple('changed their password'),
  PASSWORD_LINK_CREATED: aboutUser('created a link to set the password of'),
  PASSWORD_LINK_REQUESTED: (event) => (
    <>
      Someone asked for a link to reset the password of <AffectedUser event={event} />
    </>
  ),
  PASSWORD_SET: simple('set their password with a link'),
  USER_CREATED: aboutUser('added the user'),
  USER_UPDATED: (event) => {
    const status = onlyChange(event, 'status');
    const verb =
      status === 'INACTIVE' ? 'deactivated' : status === null ? 'changed' : 'reactivated';
    return aboutUser(`${verb} the user`)(event);
  },
  USER_LINKED: simple('signed in with single sign-on for the first time'),
  PROJECT_CREATED: aboutThing('created'),
  PROJECT_UPDATED: aboutThing('changed'),
  PROJECT_DELETED: aboutThing('deleted'),
  PROJECT_MEMBER_SET: memberSet,
  PROJECT_MEMBER_REMOVED: memberRemoved,
  PROJECT_SERVICE_ADDED: (event) => (
    <>
      <Actor event={event} /> added <ServiceName id={valuesOf(event, 'serviceId').after} /> to{' '}
      <Thing event={event} />
    </>
  ),
  PROJECT_SERVICE_REMOVED: (event) => (
    <>
      <Actor event={event} /> removed <ServiceName id={valuesOf(event, 'serviceId').before} /> from{' '}
      <Thing event={event} />
    </>
  ),
  FLOW_CREATED: aboutThing('created'),
  FLOW_UPDATED: (event) => {
    const status = onlyChange(event, 'status');
    const verb =
      status === 'ARCHIVED' ? 'archived' : status === null ? 'changed' : 'took out of the archive';
    return aboutThing(verb)(event);
  },
  FLOW_DELETED: aboutThing('deleted'),
  FLOW_MEMBER_SET: memberSet,
  FLOW_MEMBER_REMOVED: memberRemoved,
  DRAFT_SAVED: (event) =>
    aboutThing(`saved a draft of version ${valuesOf(event, 'version').after} of`)(event),
  DRAFT_DELETED: (event) =>
    aboutThing(`deleted the draft of version ${valuesOf(event, 'version').before} of`)(event),
  VERSION_FINALIZED: (event) =>
    aboutThing(`finalized version ${valuesOf(event, 'version').after} of`)(event),
  SETTING_CREATED: aboutVersion('published', 'to'),
  SETTING_UPDATED: (event) => {
    const enabled = onlyChange(event, 'enabled');
    if (enabled !== null) {
      return aboutVersion(enabled === 'true' ? 'switched on' : 'switched off', 'in')(event);
    }
    if (valuesOf(event, 'versionId').after === null) {
      return aboutVersion('changed the settings of', 'in')(event);
    }
    return event.version === null
      ? inEnvironment('published another version of', 'to')(event)
      : aboutVersion('published', 'to')(event);
  },
  SETTING_REMOVED: aboutVersion('removed', 'from'),
  VERSION_STARTED: (event) => (
    <>
      Version {event.version} of <Thing event={event} /> started by itself in{' '}
      <EnvironmentName event={event} />
    </>
  ),
  VERSION_STARTED_ANYWAY: (event) => (
    <>{aboutVersion('started', 'in')(event)} without waiting any longer for all instances</>
  ),
  // The entry names the version that stays. The one that never started is what was there before.
  PUBLICATION_CANCELLED: (event) => {
    const version = Number(valuesOf(event, 'version').before ?? event.version);
    return <>{aboutVersion('cancelled', 'in')({ ...event, version })} before it started</>;
  },
  SERVICE_CREATED: aboutThing('added'),
  SERVICE_UPDATED: (event) => {
    const status = onlyChange(event, 'status');
    const verb =
      status === 'INACTIVE' ? 'deactivated' : status === null ? 'changed' : 'reactivated';
    return aboutThing(verb)(event);
  },
  CREDENTIAL_ISSUED: (event) =>
    inEnvironment(`generated credential ${valuesOf(event, 'credentialId').after} for`, 'in')(event),
  CREDENTIAL_ROTATED: (event) => {
    const { before, after } = valuesOf(event, 'credentialId');
    return inEnvironment(`replaced credential ${before} with ${after} for`, 'in')(event);
  },
  CREDENTIAL_REVOKED: (event) =>
    inEnvironment(`revoked credential ${valuesOf(event, 'credentialId').before} of`, 'in')(event),
  ALLOWED_NETWORKS_REPLACED: inEnvironment('changed the allowed networks of', 'in'),
  ENVIRONMENT_CREATED: aboutThing('created'),
  ENVIRONMENT_UPDATED: (event) => {
    const status = onlyChange(event, 'status');
    const verb =
      status === 'INACTIVE' ? 'deactivated' : status === null ? 'changed' : 'reactivated';
    return aboutThing(verb)(event);
  },
  ENVIRONMENT_DELETED: aboutThing('deleted'),
  AGENT_TOKEN_CREATED: aboutThing('created'),
  AGENT_TOKEN_REVOKED: (event) => (
    <>
      {aboutThing('revoked')(event)}
      {!isOwnAccount(event) && (
        <>
          {' '}
          of <AffectedUser event={event} />
        </>
      )}
      {event.systemPart === 'AGENT_SIGN_IN' && ', because a copy of it was used'}
    </>
  ),
  SECRETS_RE_ENCRYPTED: (event) => {
    const { after: keyId } = valuesOf(event, 'masterKeyId');
    const { before, after } = valuesOf(event, 'credentials');
    return (
      <>
        <Actor event={event} /> encrypted {plural(Number(after ?? before), 'secret')} of services
        again, with the master key <code className="font-mono text-xs">{keyId}</code>
      </>
    );
  },
  SIGN_IN_FAILURES_OMITTED: () =>
    'So many sign-ins failed that Guardian does not list the others of this hour',
  AUDIT_EVENTS_REMOVED: (event) => {
    const count = Number(valuesOf(event, 'entries').after);
    const before = valuesOf(event, 'entriesBefore').after;
    return (
      <>
        Guardian removed {plural(count, 'entry', 'entries')} of the audit log
        {before !== null && (
          <>
            {' '}
            from before <DateTime at={before} />
          </>
        )}
        , because they were too old to keep
      </>
    );
  },
};

function unknownAction(event: AuditEvent): ReactNode {
  return (
    <>
      <Actor event={event} /> did something that this console does not know yet: “
      {inWords(event.action)}”
      {event.objectId !== null && (
        <>
          {', '}
          <Thing event={event} />
        </>
      )}
      {event.affectedUserId !== null && (
        <>
          {' '}
          for <AffectedUser event={event} />
        </>
      )}
      {event.environmentId !== null && (
        <>
          {' '}
          in <EnvironmentName event={event} />
        </>
      )}
    </>
  );
}

function simple(what: string): SentenceFor {
  return (event) => (
    <>
      <Actor event={event} /> {what}
    </>
  );
}

function aboutUser(what: string): SentenceFor {
  return (event) => (
    <>
      <Actor event={event} /> {what} <AffectedUser event={event} />
    </>
  );
}

function aboutThing(what: string): SentenceFor {
  return (event) => (
    <>
      <Actor event={event} /> {what} <Thing event={event} />
    </>
  );
}

function inEnvironment(what: string, preposition: string): SentenceFor {
  return (event) => (
    <>
      {aboutThing(what)(event)} {preposition} <EnvironmentName event={event} />
    </>
  );
}

/** What runs somewhere is always one version, which very old entries do not name. */
function aboutVersion(what: string, preposition: string): SentenceFor {
  return (event) =>
    inEnvironment(
      event.version === null ? what : `${what} version ${event.version} of`,
      preposition,
    )(event);
}

function memberSet(event: AuditEvent): ReactNode {
  const { before, after } = valuesOf(event, 'accessLevel');
  const whom = isOwnAccount(event) ? 'themselves' : <AffectedUser event={event} />;
  return before === null ? (
    <>
      <Actor event={event} /> gave {whom} {accessLabel(after)} access to <Thing event={event} />
    </>
  ) : (
    <>
      <Actor event={event} /> changed the access of {whom} to <Thing event={event} /> from{' '}
      {accessLabel(before)} to {accessLabel(after)}
    </>
  );
}

function memberRemoved(event: AuditEvent): ReactNode {
  return (
    <>
      <Actor event={event} /> took the {accessLabel(valuesOf(event, 'accessLevel').before)} access
      to <Thing event={event} /> from{' '}
      {isOwnAccount(event) ? 'themselves' : <AffectedUser event={event} />}
    </>
  );
}

function accessLabel(level: string | null): string {
  return level === null ? 'unknown' : textFor(ACCESS_LABELS, level);
}
