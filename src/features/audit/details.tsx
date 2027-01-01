import { Link } from '@tanstack/react-router';
import { Fragment, type ComponentType, type ReactNode } from 'react';
import type { AuditChange, AuditEvent } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { textLink } from '@/components/ui/text-link';
import { MODE_LABELS } from '@/features/flows';
import { ROLES } from '@/features/users';
import { formatDuration } from '@/lib/format';
import { fieldInWords, inWords, known, textFor } from '@/lib/known';
import { onlyChange, valuesOf } from './changes';
import { FlowNameOf, ProjectNameOf } from './names';
import { hasSentence } from './sentence';

/** `only` for something that was not there before, or is not there any more. */
type Position = 'before' | 'after' | 'only';

interface Field {
  label: string;
  show: (value: string, event: AuditEvent, position: Position) => ReactNode;
  /** Said for something new too. Other fields of it are only worth a line when they change. */
  isSaidWhenNew?: boolean;
}

const asItIs = (value: string) => value;
const ALL_FLOWS = 'All flows of the person, also later ones';
const yesOrNo = (value: string) => (value === 'true' ? 'Yes' : 'No');

const STATUSES: Record<string, string> = {
  ACTIVE: 'Active',
  INVITED: 'Invited',
  INACTIVE: 'Inactive',
  ARCHIVED: 'Archived',
};

/** For entries that only have the ID. The page of the version says its number. */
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
        {versionNumber(event, position) ?? VERSION_LINKS[position]}
      </VersionLink>
    ),
    isSaidWhenNew: true,
  },
  displayName: { label: 'Name', show: asItIs },
  name: { label: 'Name', show: asItIs },
  description: { label: 'Description', show: asItIs },
  role: {
    label: 'Role',
    show: (role) => known(ROLES, role)?.label ?? inWords(role),
    isSaidWhenNew: true,
  },
  email: { label: 'Email', show: asItIs },
  emergency: { label: 'Emergency account', show: yesOrNo, isSaidWhenNew: true },
  status: { label: 'Status', show: (status) => textFor(STATUSES, status) },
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
    show: (mode) => textFor(MODE_LABELS, mode),
    isSaidWhenNew: true,
  },
  enabled: { label: 'Switched on', show: yesOrNo },
  allFlows: {
    label: 'Can reach',
    show: (all) => (all === 'true' ? ALL_FLOWS : 'Only what was chosen'),
    isSaidWhenNew: true,
  },
  projectIds: {
    label: 'Projects',
    // Entries from before tokens for single flows say "all" here.
    show: (ids) => (ids === 'all' ? ALL_FLOWS : <Names ids={ids} of={ProjectNameOf} />),
    isSaidWhenNew: true,
  },
  flowIds: {
    label: 'Single flows',
    show: (ids) => <Names ids={ids} of={FlowNameOf} />,
    isSaidWhenNew: true,
  },
  readOnly: { label: 'Can only read', show: yesOrNo, isSaidWhenNew: true },
  readsAuditLog: { label: 'Can read the audit log', show: yesOrNo, isSaidWhenNew: true },
  client: { label: 'Calls itself', show: (name) => name, isSaidWhenNew: true },
  expiresAt: { label: 'Expires', show: (at) => <DateTime at={at} />, isSaidWhenNew: true },
};

function versionNumber(event: AuditEvent, position: Position): string | null {
  const { before, after } = valuesOf(event, 'version');
  return position === 'only' ? (before ?? after) : position === 'before' ? before : after;
}

/** What exactly changed, for sentences that leave it open. */
export function Details({ event }: { event: AuditEvent }) {
  const isSaid =
    hasSentence(event) &&
    (onlyChange(event, 'status') !== null || onlyChange(event, 'enabled') !== null);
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
  if (!hasSentence(event)) {
    return true;
  }
  const shown = known(FIELDS, field);
  if (!shown || event.action.endsWith('_DELETED')) {
    return false;
  }
  const isNew = event.action.endsWith('_CREATED');
  return !isNew || (shown.isSaidWhenNew === true && (before ?? after) !== null);
}

function Change({
  change: { field, before, after },
  event,
}: {
  change: AuditChange;
  event: AuditEvent;
}) {
  const { label, show } = known(FIELDS, field) ?? { label: fieldInWords(field), show: inWords };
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
      {/* The margin keeps the links to two versions 24 pixels apart, so that both are easy to hit. */}
      <span aria-hidden className="mx-1">
        {' '}
        →{' '}
      </span>
      <span className="sr-only"> changed to </span>
      {show(after, event, 'after')}
    </>
  );
}

/** The log only has IDs, so that it never names something that the reader cannot open. */
function Names({ ids, of: Name }: { ids: string; of: ComponentType<{ id: string }> }) {
  return ids.split(', ').map((id, index) => (
    <Fragment key={id}>
      {index > 0 && ', '}
      <Name id={id} />
    </Fragment>
  ));
}

interface VersionLinkProps {
  event: AuditEvent;
  versionId: number;
  children: string;
}

function VersionLink({ event, versionId, children }: VersionLinkProps) {
  if (event.objectId === null || event.objectDeleted) {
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
