import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { AuditChange, AuditEvent, EnforcementMode, UserRole } from '@/api/types';
import { textLink } from '@/components/ui/text-link';
import { MODE_LABELS } from '@/features/flows';
import { ROLES } from '@/features/users';
import { formatDuration } from '@/lib/format';
import { onlyChange } from './changes';
import { ProjectNameOf } from './names';

/** `only` for something that was not there before, or is not there any more. */
type Position = 'before' | 'after' | 'only';

interface Field {
  label: string;
  show: (value: string, event: AuditEvent, position: Position) => ReactNode;
  /** Said for something new too. Other fields of it are only worth a line when they change. */
  isSaidWhenNew?: boolean;
}

const asItIs = (value: string) => value;

const STATUSES: Record<string, string> = {
  ACTIVE: 'Active',
  INVITED: 'Invited',
  INACTIVE: 'Inactive',
  ARCHIVED: 'Archived',
};

/** The server only gives the ID here. The page of the version says its number. */
const VERSION_LINKS: Record<Position, string> = {
  before: 'previous one',
  after: 'new one',
  only: 'show it',
};

/** In the order of the lines. What the sentence says already, such as the number of a version, is not here. */
const FIELDS: Record<string, Field> = {
  versionId: {
    label: 'Version',
    show: (id, event, position) => (
      <VersionLink event={event} versionId={Number(id)}>
        {VERSION_LINKS[position]}
      </VersionLink>
    ),
    isSaidWhenNew: true,
  },
  displayName: { label: 'Name', show: asItIs },
  name: { label: 'Name', show: asItIs },
  description: { label: 'Description', show: asItIs },
  role: { label: 'Role', show: (role) => ROLES[role as UserRole].label, isSaidWhenNew: true },
  status: { label: 'Status', show: (status) => STATUSES[status] ?? status },
  credentialRotationGracePeriodMs: {
    label: 'Rotation grace period',
    show: (ms) => formatDuration(Number(ms)),
  },
  projectId: {
    label: 'Project',
    show: (id) => <ProjectNameOf id={id} />,
    isSaidWhenNew: true,
  },
  networks: {
    label: 'Allowed networks',
    show: (networks) => networks || 'Every network',
    isSaidWhenNew: true,
  },
  audienceIds: {
    label: 'Applies to',
    show: (audiences) => audiences || 'Whole environment',
    isSaidWhenNew: true,
  },
  enforcementMode: {
    label: 'Mode',
    show: (mode) => MODE_LABELS[mode as EnforcementMode],
    isSaidWhenNew: true,
  },
  enabled: { label: 'Switched on', show: (enabled) => (enabled === 'true' ? 'Yes' : 'No') },
};

/** What exactly changed, for sentences that leave it open. */
export function Details({ event }: { event: AuditEvent }) {
  const isSaid = onlyChange(event, 'status') !== null || onlyChange(event, 'enabled') !== null;
  const lines = isSaid ? [] : inOrder(event.changes).filter((it) => isWorthALine(it, event));
  if (lines.length === 0) {
    return null;
  }
  return (
    <ul className="mt-1 flex flex-col gap-0.5 text-xs break-words text-muted">
      {lines.map((change) => (
        <li key={change.field}>
          <Change change={change} event={event} />
        </li>
      ))}
    </ul>
  );
}

/** The server sorts them by the names of its fields, which nobody sees here. */
function inOrder(changes: AuditChange[]): AuditChange[] {
  const order = Object.keys(FIELDS);
  return changes.toSorted((a, b) => order.indexOf(a.field) - order.indexOf(b.field));
}

function isWorthALine({ field, before, after }: AuditChange, event: AuditEvent): boolean {
  const known = FIELDS[field];
  if (!known || event.action.endsWith('_DELETED')) {
    return false;
  }
  const isNew = event.action.endsWith('_CREATED');
  return !isNew || (known.isSaidWhenNew === true && (before ?? after) !== null);
}

function Change({
  change: { field, before, after },
  event,
}: {
  change: AuditChange;
  event: AuditEvent;
}) {
  const known = FIELDS[field];
  if (!known) {
    return null;
  }
  const { label, show } = known;
  if (before === null && after === null) {
    // The server keeps no texts that people write about each other or about their work.
    return `${label} changed`;
  }
  if (before === null || after === null) {
    return (
      <>
        {label}: {show(before ?? after ?? '', event, 'only')}
      </>
    );
  }
  return (
    <>
      {label}: {show(before, event, 'before')}
      <span aria-hidden> → </span>
      <span className="sr-only"> changed to </span>
      {show(after, event, 'after')}
    </>
  );
}

interface VersionLinkProps {
  event: AuditEvent;
  versionId: number;
  children: string;
}

function VersionLink({ event, versionId, children }: VersionLinkProps) {
  if (event.objectId === null || event.objectName === null) {
    return 'deleted with the flow';
  }
  return (
    <Link
      to="/flows/$flowId/versions/$versionId"
      params={{ flowId: event.objectId, versionId }}
      className={textLink()}
    >
      {children}
    </Link>
  );
}
