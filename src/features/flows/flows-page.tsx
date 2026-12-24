import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Plus, SearchX, Server, Workflow } from 'lucide-react';
import { useDeferredValue, useState, type ReactNode } from 'react';
import type { EditorSessionSummary, EntityStatus, Flow } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Page, Panel } from '@/components/ui/page';
import { SearchInput } from '@/components/ui/search-input';
import { Segmented } from '@/components/ui/segmented';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useHasRole } from '@/features/auth';
import { servicesQuery } from '@/features/services';
import { formatDateTime } from '@/lib/format';
import { NewFlowDialog } from './new-flow-dialog';
import { OpenSessionsError, useOpenSessions } from './open-sessions';
import { flowsQuery } from './queries';
import { SessionNotice } from './session-notice';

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
      {canEdit && <UnsavedFlows flows={flows.data} />}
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
        icon={Server}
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
    <EmptyState title="No flows yet" icon={Workflow} action={newButton}>
      Describe a sequence such as booking, payment and confirmation, and Guardian checks that
      requests follow it.
    </EmptyState>
  );
}

function FlowList({ flows }: { flows: Flow[] }) {
  const search = useSearch({ from: '/signed-in/layout/flows' });
  const navigate = useNavigate({ from: '/flows' });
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
        <SearchInput
          label="Filter by name"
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
            icon={SearchX}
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
            {matches.map((flow) => (
              <FlowRow key={flow.id} flow={flow} />
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}

function FlowRow({ flow }: { flow: Flow }) {
  const newest = flow.newestVersion;
  return (
    <Tr>
      <Td className="max-w-md min-w-44">
        <Link
          to="/flows/$flowId"
          params={{ flowId: flow.id }}
          className={textLink({ variant: 'title' })}
        >
          {flow.name}
        </Link>
        {flow.description && (
          <p className="line-clamp-2 break-words text-muted">{flow.description}</p>
        )}
      </Td>
      <Td className="whitespace-nowrap">
        {flow.publishedVersion === null ? (
          <span className="text-muted">Not published</span>
        ) : (
          <>
            Version {flow.publishedVersion}
            {flow.publishedAt && (
              <div className="text-xs text-muted">since {formatDateTime(flow.publishedAt)}</div>
            )}
          </>
        )}
      </Td>
      <Td className="whitespace-nowrap">
        <span className="flex items-center gap-2">
          Version {newest.version}
          {newest.status === 'DRAFT' && <Badge tone="warning">Draft</Badge>}
        </span>
      </Td>
      <Td>
        <StatusBadge status={flow.status} />
      </Td>
    </Tr>
  );
}

/** Changes to flows that have no page: never saved as a draft, or deleted in the meantime. */
function UnsavedFlows({ flows }: { flows: Flow[] | undefined }) {
  const { sessions, hasFailed, retry } = useOpenSessions();
  if (hasFailed) {
    return <OpenSessionsError onRetry={retry} />;
  }
  // A flow that was just created can be missing from an older list, but its session is not stale.
  const isDeleted = ({ stale, flowId }: EditorSessionSummary) =>
    stale && flows !== undefined && !flows.some((flow) => flow.id === flowId);
  return sessions.map((session) => {
    const name = <strong className="font-medium">{session.flowName}</strong>;
    const until = formatDateTime(session.expiresAt);
    if (session.flowId === null) {
      return (
        <SessionNotice
          key={session.id}
          session={session}
          flowName={session.flowName}
          openLabel="Continue editing"
        >
          {name} has not been saved as a draft yet. Guardian keeps it until {until}.
        </SessionNotice>
      );
    }
    return (
      isDeleted(session) && (
        <SessionNotice
          key={session.id}
          session={session}
          flowName={session.flowName}
          openLabel="Open changes"
        >
          {name} was deleted, so your changes to it can no longer be saved. You can still open them
          to download a copy. Guardian keeps them until {until}.
        </SessionNotice>
      )
    );
  });
}
