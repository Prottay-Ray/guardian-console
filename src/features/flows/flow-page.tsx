import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { failureText, hasCode } from '@/api/errors';
import type { Flow, FlowVersion } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { useActorName, useHasRole } from '@/features/auth';
import { formatDateTime } from '@/lib/format';
import { DiscardChangesDialog } from './discard-changes-dialog';
import { FlowSettings } from './flow-settings';
import { MODE_LABELS } from './modes';
import { useOpenSessions, type OpenSession } from './open-sessions';
import { flowQuery, publicationsQuery, versionsQuery } from './queries';
import { useOpenEditor } from './use-open-editor';
import { VersionActions } from './version-actions';
import { VersionBadges } from './version-badges';

const TABS = ['versions', 'history', 'settings'] as const;
type Tab = (typeof TABS)[number];

export interface FlowSearch {
  tab?: Tab;
}

export function parseFlowSearch(search: Record<string, unknown>): FlowSearch {
  const tab = TABS.find((it) => it === search.tab);
  return tab && tab !== 'versions' ? { tab } : {};
}

export function BackToFlowsLink() {
  return (
    <Link to="/flows" className="text-muted hover:underline">
      Flows
    </Link>
  );
}

export function FlowPage() {
  const { flowId } = useParams({ from: '/signed-in/layout/flows/$flowId' });
  const { tab = 'versions' } = useSearch({ from: '/signed-in/layout/flows/$flowId' });
  const navigate = useNavigate({ from: '/flows/$flowId' });
  const canEdit = useHasRole('EDITOR');
  const flow = useQuery(flowQuery(flowId));
  const versions = useQuery(versionsQuery(flowId));
  const session = useOpenSessions().find((it) => it.flowId === flowId);

  if (flow.isPending || versions.isPending) {
    return (
      <Page title="Flow" back={<BackToFlowsLink />}>
        <Panel>
          <LoadingRows />
        </Panel>
      </Page>
    );
  }
  if (flow.isLoadingError || versions.isLoadingError) {
    const error = flow.error ?? versions.error;
    return (
      <Page title="Flow" back={<BackToFlowsLink />}>
        <Panel>
          {hasCode(error, 'NOT_FOUND') ? (
            <EmptyState title="This flow does not exist">
              The link may be wrong, or the flow was deleted with its only draft.
            </EmptyState>
          ) : (
            <ErrorState
              error={error}
              onRetry={() => void Promise.all([flow.refetch(), versions.refetch()])}
            />
          )}
        </Panel>
      </Page>
    );
  }

  return (
    <Page
      title={flow.data.name}
      back={<BackToFlowsLink />}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge status={flow.data.status} />
          {flow.data.description}
        </span>
      }
      actions={
        canEdit && (
          <EditButton flow={flow.data} newest={versions.data[0]} openSession={session ?? null} />
        )
      }
    >
      {canEdit && session && <UnsavedChanges session={session} />}
      <Tabs
        label="Flow"
        value={tab}
        onChange={(next) => void navigate({ search: { tab: next }, replace: true })}
        tabs={[
          {
            value: 'versions',
            label: 'Versions',
            content: <VersionTable flow={flow.data} versions={versions.data} />,
          },
          {
            value: 'history',
            label: 'Publish history',
            content: <PublishHistory flow={flow.data} versions={versions.data} />,
          },
          {
            value: 'settings',
            label: 'Settings',
            content: <FlowSettings key={flowId} flow={flow.data} />,
          },
        ]}
      />
    </Page>
  );
}

interface EditButtonProps {
  flow: Flow;
  newest: FlowVersion | undefined;
  openSession: OpenSession | null;
}

/** One clear next step: continue, change the draft, or start a new version. */
function EditButton({ flow, newest, openSession }: EditButtonProps) {
  const openEditor = useOpenEditor({ onError: (error) => toast.error(failureText(error)) });
  if (openSession) {
    return (
      <Button variant="primary" asChild>
        <Link to="/editor/$sessionId" params={{ sessionId: openSession.id }}>
          Continue editing
        </Link>
      </Button>
    );
  }
  return (
    <Button
      variant="primary"
      pending={openEditor.isPending}
      onClick={() => openEditor.mutate({ flowId: flow.id })}
    >
      {newest?.status === 'DRAFT' ? `Edit version ${newest.version}` : 'New version'}
    </Button>
  );
}

function UnsavedChanges({ session }: { session: OpenSession }) {
  const [isDiscarding, setDiscarding] = useState(false);
  return (
    <Notice
      action={
        <Button size="sm" onClick={() => setDiscarding(true)}>
          Discard changes
        </Button>
      }
    >
      You have changes that are not in a draft yet. Guardian keeps them until{' '}
      {formatDateTime(session.expiresAt)}.
      {isDiscarding && (
        <DiscardChangesDialog session={session} onClose={() => setDiscarding(false)} />
      )}
    </Notice>
  );
}

function VersionTable({ flow, versions }: { flow: Flow; versions: FlowVersion[] }) {
  const actorName = useActorName();
  return (
    <Panel>
      <Table
        label="Versions"
        head={
          <>
            <Th>Version</Th>
            <Th>Mode</Th>
            <Th>Last change</Th>
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          </>
        }
      >
        {versions.map((version) => (
          <Tr key={version.id}>
            <Td className="whitespace-nowrap">
              <Link
                to="/flows/$flowId/versions/$versionId"
                params={{ flowId: flow.id, versionId: version.id }}
                className="mr-2 font-medium hover:underline"
              >
                Version {version.version}
              </Link>
              <VersionBadges flow={flow} version={version} />
            </Td>
            <Td>{MODE_LABELS[version.enforcementMode]}</Td>
            <Td className="whitespace-nowrap">
              {formatDateTime(version.modifiedAt)}
              <div className="text-xs text-muted">{actorName(version.modifiedBy)}</div>
            </Td>
            <Td className="py-1.5 text-right">
              <VersionActions flow={flow} version={version} versions={versions} />
            </Td>
          </Tr>
        ))}
      </Table>
    </Panel>
  );
}

function PublishHistory({ flow, versions }: { flow: Flow; versions: FlowVersion[] }) {
  const actorName = useActorName();
  const publications = useQuery(publicationsQuery(flow.id));
  const versionLabel = (id: number) => {
    const number = versions.find((version) => version.id === id)?.version;
    return number === undefined ? 'A deleted version' : `Version ${number}`;
  };
  if (publications.isPending) {
    return (
      <Panel>
        <LoadingRows />
      </Panel>
    );
  }
  if (publications.isLoadingError) {
    return (
      <Panel>
        <ErrorState error={publications.error} onRetry={() => void publications.refetch()} />
      </Panel>
    );
  }
  if (publications.data.length === 0) {
    return (
      <Panel>
        <EmptyState title="Never published">
          Finalize a version, then publish it to start checking requests.
        </EmptyState>
      </Panel>
    );
  }
  return (
    <Panel>
      <Table
        label="Publish history"
        head={
          <>
            <Th>Published</Th>
            <Th>Replaced</Th>
            <Th>When</Th>
            <Th>By</Th>
          </>
        }
      >
        {publications.data.map((publication) => (
          <Tr key={publication.id}>
            <Td className="font-medium">
              <Link
                to="/flows/$flowId/versions/$versionId"
                params={{ flowId: flow.id, versionId: publication.flowVersionId }}
                className="hover:underline"
              >
                {versionLabel(publication.flowVersionId)}
              </Link>
            </Td>
            <Td className="text-muted">
              {publication.previousVersionId === null
                ? 'Nothing, first publish'
                : versionLabel(publication.previousVersionId)}
            </Td>
            <Td className="whitespace-nowrap">{formatDateTime(publication.publishedAt)}</Td>
            <Td>{actorName(publication.publishedBy)}</Td>
          </Tr>
        ))}
      </Table>
    </Panel>
  );
}
