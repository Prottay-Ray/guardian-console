import { useQuery } from '@tanstack/react-query';
import { lazyRouteComponent, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { Suspense } from 'react';
import { hasAccess } from '@/api/access';
import { hasCode } from '@/api/errors';
import type { Flow, FlowVersion } from '@/api/types';
import { MissingState } from '@/components/query-panel';
import { StatusBadge } from '@/components/status-badge';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import {
  BackToFlowsLink,
  flowQuery,
  OpenSessionsError,
  ProjectName,
  useOpenSessions,
  versionsQuery,
} from '@/features/flows';
import { PeoplePanel } from '@/features/people';
import { EditButton } from './edit-button';
import { FlowMenu } from './flow-menu';
import { EnvironmentList } from './environment-list';
import type { FlowSearch, FlowTab } from './flow-search';
import { FlowSettings } from './flow-settings';
import { PublishHistory } from './publish-history';
import { UnsavedChanges } from './unsaved-changes';
import { VersionTable } from './version-table';

// The canvas is large, and the other tabs do not need it.
const FlowOverview = lazyRouteComponent(() => import('./flow-overview'), 'FlowOverview');

export function FlowPage() {
  const { flowId } = useParams({ from: '/signed-in/layout/flows/$flowId' });
  const flow = useQuery(flowQuery(flowId));
  const versions = useQuery(versionsQuery(flowId));
  // A flow that someone lost access to can still be in the cache.
  const isMissing = [flow, versions].some((query) => hasCode(query.error, 'NOT_FOUND'));
  if (flow.data && versions.data && !isMissing) {
    return <LoadedFlow flow={flow.data} versions={versions.data} />;
  }
  const failed = [flow, versions].find((query) => query.isLoadingError);
  return (
    <Page wide title="Flow" back={<BackToFlowsLink />}>
      <Panel>
        {isMissing ? (
          <MissingState what="flow" />
        ) : failed ? (
          <ErrorState
            error={failed.error}
            onRetry={() => void Promise.all([flow.refetch(), versions.refetch()])}
          />
        ) : (
          <LoadingRows />
        )}
      </Panel>
    </Page>
  );
}

interface LoadedFlowProps {
  flow: Flow;
  versions: FlowVersion[];
}

function LoadedFlow({ flow, versions }: LoadedFlowProps) {
  const openSessions = useOpenSessions();
  const sessions = openSessions.sessions.filter((it) => it.flowId === flow.id);
  // The most recently changed one that can still be saved.
  const current = sessions.find((it) => !it.stale) ?? null;
  const isArchived = flow.status === 'ARCHIVED';
  const canEdit = hasAccess(flow, 'EDITOR');
  return (
    <Page
      wide
      title={flow.name}
      back={<BackToFlowsLink />}
      description={
        <>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Project <ProjectName project={flow.project} />
            </span>
            {isArchived && <StatusBadge status="ARCHIVED" />}
          </span>
          {flow.description && <p className="mt-1">{flow.description}</p>}
        </>
      }
      actions={
        canEdit &&
        !isArchived && (
          <>
            <FlowMenu flow={flow} hasUnsavedChanges={current !== null} />
            <EditButton
              flow={flow}
              newest={versions[0]}
              current={current}
              isLoading={openSessions.isLoading}
            />
          </>
        )
      }
    >
      {isArchived && (
        <Notice>
          This flow is archived, so it can only be read.
          {hasAccess(flow, 'MANAGER')
            ? ' You can restore it under Settings.'
            : ' A manager can restore it.'}
        </Notice>
      )}
      {canEdit && openSessions.hasFailed && <OpenSessionsError onRetry={openSessions.retry} />}
      {sessions.map((session) => (
        <UnsavedChanges
          key={session.id}
          session={session}
          flowName={flow.name}
          isCurrent={session === current}
        />
      ))}
      <FlowTabs flow={flow} versions={versions} />
    </Page>
  );
}

function FlowTabs({ flow, versions }: LoadedFlowProps) {
  const { tab, environment } = useSearch({ from: '/signed-in/layout/flows/$flowId' });
  const navigate = useNavigate({ from: '/flows/$flowId' });
  const show = (search: FlowSearch) => void navigate({ search, replace: true });
  const tabs: TabItem<FlowTab>[] = [
    {
      value: 'overview',
      label: 'Overview',
      fills: true,
      content: (
        <Suspense fallback={<LoadingRows />}>
          <FlowOverview flow={flow} versions={versions} />
        </Suspense>
      ),
    },
    {
      value: 'versions',
      label: 'Versions',
      content: <VersionTable flow={flow} versions={versions} />,
    },
    {
      value: 'history',
      label: 'History',
      content: (
        <PublishHistory
          flow={flow}
          versions={versions}
          environmentId={environment}
          onEnvironmentChange={(next) => show({ tab: 'history', environment: next })}
        />
      ),
    },
    ...(hasAccess(flow, 'MANAGER')
      ? [{ value: 'people', label: 'People', content: <FlowPeople flow={flow} /> } as const]
      : []),
    {
      value: 'environments',
      label: 'Environments',
      content: <EnvironmentList flow={flow} versions={versions} />,
    },
    {
      value: 'settings',
      label: 'Settings',
      content: <FlowSettings key={flow.id} flow={flow} />,
    },
  ];
  return (
    <Tabs
      label="Flow"
      value={tabs.find((it) => it.value === tab)?.value ?? 'overview'}
      onChange={(next) => show({ tab: next })}
      // The overview uses the whole window. Anything else is hard to read when it is that wide.
      tabs={tabs.map((it) =>
        it.fills ? it : { ...it, content: <div className="max-w-6xl">{it.content}</div> },
      )}
    />
  );
}

function FlowPeople({ flow }: { flow: Flow }) {
  return (
    <PeoplePanel target={{ flowId: flow.id }} what="this flow">
      People added here have access to this flow only. To give someone access to all flows of{' '}
      <ProjectName project={flow.project} />, add them to the project.
    </PeoplePanel>
  );
}
