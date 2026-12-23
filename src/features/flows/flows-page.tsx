import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useDeferredValue, useState, type ReactNode } from 'react';
import type { EntityStatus, Flow } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState, ErrorState, LoadingRows, Skeleton } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { useHasRole } from '@/features/auth';
import { servicesQuery } from '@/features/services';
import { formatDateTime } from '@/lib/format';
import { DiscardChangesDialog } from './discard-changes-dialog';
import { NewFlowDialog } from './new-flow-dialog';
import { useOpenSessions, type OpenSession } from './open-sessions';
import { flowsQuery, versionsQuery } from './queries';

export interface FlowsSearch {
  q?: string;
  status?: EntityStatus;
}

export function parseFlowsSearch(search: Record<string, unknown>): FlowsSearch {
  const result: FlowsSearch = {};
  if (typeof search.q === 'string' && search.q) {
    result.q = search.q;
  }
  if (search.status === 'ACTIVE' || search.status === 'INACTIVE') {
    result.status = search.status;
  }
  return result;
}

// The version columns need one request per row, so rows are added in steps.
const ROWS_PER_STEP = 25;

export function FlowsPage() {
  const canEdit = useHasRole('EDITOR');
  const flows = useQuery(flowsQuery);
  const [isCreating, setCreating] = useState(false);
  const newButton = canEdit && (
    <Button variant="primary" onClick={() => setCreating(true)}>
      <Plus aria-hidden /> New flow
    </Button>
  );
  return (
    <Page
      title="Flows"
      description="The request sequences that Guardian checks."
      actions={flows.data?.length ? newButton : null}
    >
      {canEdit && <UnsavedFlows />}
      {flows.isPending ? (
        <Panel>
          <LoadingRows />
        </Panel>
      ) : flows.isLoadingError ? (
        <Panel>
          <ErrorState error={flows.error} onRetry={() => void flows.refetch()} />
        </Panel>
      ) : flows.data.length === 0 ? (
        <Panel>
          <NoFlows newButton={newButton} />
        </Panel>
      ) : (
        <FlowList flows={flows.data} />
      )}
      {isCreating && <NewFlowDialog onClose={() => setCreating(false)} />}
    </Page>
  );
}

function NoFlows({ newButton }: { newButton: ReactNode }) {
  const isAdmin = useHasRole('ADMIN');
  const services = useQuery(servicesQuery);
  if (services.data?.length === 0) {
    return (
      <EmptyState
        title="Add a service first"
        action={
          isAdmin && (
            <Button variant="primary" asChild>
              <Link to="/services">Go to services</Link>
            </Button>
          )
        }
      >
        {isAdmin
          ? 'Every stage of a flow belongs to a service, so Guardian needs at least one.'
          : 'Every stage of a flow belongs to a service. Ask an administrator to add one.'}
      </EmptyState>
    );
  }
  return (
    <EmptyState title="No flows yet" action={newButton}>
      Describe a sequence such as booking, payment and confirmation, and Guardian checks that
      requests follow it.
    </EmptyState>
  );
}

function FlowList({ flows }: { flows: Flow[] }) {
  const search = useSearch({ from: '/signed-in/layout/flows' });
  const navigate = useNavigate({ from: '/flows' });
  const [rows, setRows] = useState(ROWS_PER_STEP);
  const query = useDeferredValue(search.q ?? '')
    .trim()
    .toLowerCase();
  const matches = flows.filter(
    (flow) =>
      flow.name.toLowerCase().includes(query) &&
      (search.status === undefined || flow.status === search.status),
  );
  const change = (next: FlowsSearch) =>
    void navigate({ search: { ...search, ...next }, replace: true });
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Input
          type="search"
          aria-label="Filter by name"
          placeholder="Filter by name"
          className="w-full sm:w-64"
          value={search.q ?? ''}
          onChange={(event) => change({ q: event.target.value || undefined })}
        />
        <Segmented
          label="Status"
          value={search.status ?? 'ALL'}
          options={[
            { value: 'ALL', label: 'All' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'INACTIVE', label: 'Inactive' },
          ]}
          onChange={(status) => change({ status: status === 'ALL' ? undefined : status })}
        />
      </div>
      <Panel>
        {matches.length === 0 ? (
          <EmptyState
            title="No flow matches"
            action={
              <Button onClick={() => change({ q: undefined, status: undefined })}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <Table
            label="Flows"
            head={
              <>
                <Th>Name</Th>
                <Th>Live</Th>
                <Th>Newest</Th>
                <Th>Status</Th>
              </>
            }
          >
            {matches.slice(0, rows).map((flow) => (
              <FlowRow key={flow.id} flow={flow} />
            ))}
          </Table>
        )}
      </Panel>
      {matches.length > rows && (
        <Button className="self-center" onClick={() => setRows(rows + ROWS_PER_STEP)}>
          Show more ({matches.length - rows} left)
        </Button>
      )}
    </>
  );
}

function FlowRow({ flow }: { flow: Flow }) {
  const versions = useQuery(versionsQuery(flow.id));
  const live = versions.data?.find((version) => version.id === flow.publishedVersionId);
  const newest = versions.data?.[0];
  return (
    <Tr>
      <Td className="max-w-md">
        <Link
          to="/flows/$flowId"
          params={{ flowId: flow.id }}
          className="font-medium break-words hover:underline"
        >
          {flow.name}
        </Link>
        {flow.description && (
          <p className="line-clamp-2 break-words text-muted">{flow.description}</p>
        )}
      </Td>
      {versions.isPending ? (
        <Td colSpan={2}>
          <Skeleton className="h-5 w-40" />
        </Td>
      ) : versions.isLoadingError ? (
        <Td colSpan={2} className="text-muted">
          Versions could not be loaded
        </Td>
      ) : (
        <>
          <Td className="whitespace-nowrap">
            {live ? (
              <>
                Version {live.version}
                {flow.publishedAt && (
                  <div className="text-xs text-muted">since {formatDateTime(flow.publishedAt)}</div>
                )}
              </>
            ) : (
              <span className="text-muted">Not published</span>
            )}
          </Td>
          <Td className="whitespace-nowrap">
            {newest && (
              <span className="flex items-center gap-2">
                Version {newest.version}
                {newest.status === 'DRAFT' && <Badge tone="warning">Draft</Badge>}
              </span>
            )}
          </Td>
        </>
      )}
      <Td>
        <StatusBadge status={flow.status} />
      </Td>
    </Tr>
  );
}

/** Flows that were started but never saved exist only as an editing session. */
function UnsavedFlows() {
  return useOpenSessions()
    .filter((session) => session.flowId === null)
    .map((session) => <UnsavedFlow key={session.id} session={session} />);
}

function UnsavedFlow({ session }: { session: OpenSession }) {
  const [isDiscarding, setDiscarding] = useState(false);
  return (
    <Notice
      action={
        <>
          <Button size="sm" asChild>
            <Link to="/editor/$sessionId" params={{ sessionId: session.id }}>
              Continue
            </Link>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDiscarding(true)}>
            Discard
          </Button>
        </>
      }
    >
      <strong className="font-medium">{session.flowName}</strong> has not been saved as a draft yet.
      Guardian keeps it until {formatDateTime(session.expiresAt)}.
      {isDiscarding && (
        <DiscardChangesDialog session={session} onClose={() => setDiscarding(false)} />
      )}
    </Notice>
  );
}
