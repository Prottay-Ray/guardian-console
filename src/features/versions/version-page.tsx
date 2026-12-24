import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { failureText, hasCode } from '@/api/errors';
import type { Flow, FlowVersion } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Page, Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { textLink } from '@/components/ui/text-link';
import { useHasRole } from '@/features/auth';
import { FlowCanvas, NO_SELECTION, serviceNameOf, StageDetails } from '@/features/flow-graph';
import {
  compareSearch,
  flowQuery,
  MODE_EFFECTS,
  ModeLabel,
  publishLabel,
  useOpenEditor,
  VersionActions,
  VersionBadges,
  versionsQuery,
} from '@/features/flows';
import { useServiceNames } from '@/features/services';
import { versionQuery } from './queries';
import { plural } from '@/lib/format';

export function BackToFlowLink({ flow }: { flow: Flow }) {
  return (
    <Link
      to="/flows/$flowId"
      params={{ flowId: flow.id }}
      className={textLink({ variant: 'muted' })}
    >
      {flow.name}
    </Link>
  );
}

export function VersionPage() {
  const { flowId, versionId } = useParams({
    from: '/signed-in/layout/flows/$flowId/versions/$versionId',
  });
  const flow = useQuery(flowQuery(flowId));
  const versions = useQuery(versionsQuery(flowId));
  const detail = useQuery(versionQuery(flowId, versionId));
  const serviceNames = useServiceNames();
  const [selection, setSelection] = useState(NO_SELECTION);

  const failed = [flow, versions, detail].find((query) => query.isLoadingError);
  if (failed) {
    return (
      <Page title="Version">
        <Panel>
          {hasCode(failed.error, 'NOT_FOUND') ? (
            <EmptyState title="This version does not exist">
              The link may be wrong, or the draft was deleted.
            </EmptyState>
          ) : (
            <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
          )}
        </Panel>
      </Page>
    );
  }
  if (!flow.data || !versions.data || !detail.data) {
    return (
      <Page title="Version">
        <Panel>
          <LoadingRows />
        </Panel>
      </Page>
    );
  }

  const { version, graph } = detail.data;
  const selected = graph.stages.find((it) => it.stageKey === selection.stageKeys[0]);
  return (
    <Page
      wide
      documentTitle={`Version ${version.version} of ${flow.data.name}`}
      title={
        <span className="flex flex-wrap items-center gap-2">
          Version {version.version}
          <VersionBadges flow={flow.data} version={version} />
        </span>
      }
      back={<BackToFlowLink flow={flow.data} />}
      actions={
        <>
          <MainAction flow={flow.data} version={version} versions={versions.data} />
          <VersionActions flow={flow.data} version={version} versions={versions.data} />
        </>
      }
    >
      <Panel className="grid lg:h-[calc(100dvh-9.5rem)] lg:min-h-120 lg:grid-cols-[1fr_20rem]">
        <div className="h-[60dvh] min-h-80 lg:h-auto">
          {graph.stages.length === 0 ? (
            <EmptyState title="This version has no stages" />
          ) : (
            <FlowCanvas
              label={`Stages of version ${version.version}`}
              graph={graph}
              serviceNames={serviceNames}
              selection={selection}
              onSelectionChange={setSelection}
            />
          )}
        </div>
        <aside
          aria-label="Details"
          className="overflow-y-auto border-t border-line p-5 lg:border-t-0 lg:border-l"
        >
          {selected ? (
            <StageDetails
              graph={graph}
              stage={selected}
              serviceName={serviceNameOf({ serviceNames }, selected.serviceId)}
            />
          ) : (
            <VersionSummary version={version} stageCount={graph.stages.length} />
          )}
        </aside>
      </Panel>
    </Page>
  );
}

function VersionSummary({ version, stageCount }: { version: FlowVersion; stageCount: number }) {
  return (
    <>
      <h2 className="text-base">{plural(stageCount, 'stage')}</h2>
      <p className="mt-1 text-muted">Select a stage to see its settings.</p>
      <dl className="mt-4 flex flex-col gap-3 border-t border-line pt-3">
        <div>
          <dt className="text-xs text-muted">Mode</dt>
          <dd className="mt-0.5 font-medium">
            <ModeLabel mode={version.enforcementMode} />
          </dd>
          <dd className="text-muted">{MODE_EFFECTS[version.enforcementMode]}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Context</dt>
          <dd className="mt-0.5 font-medium">
            {version.contextPropagationEnabled ? 'Passed between stages' : 'Not passed'}
          </dd>
          <dd className="text-muted">
            {version.contextPropagationEnabled
              ? 'Later stages can use values from earlier ones.'
              : 'Stages do not receive values from earlier ones.'}
          </dd>
        </div>
      </dl>
    </>
  );
}

interface MainActionProps {
  flow: Flow;
  version: FlowVersion;
  versions: FlowVersion[];
}

/** Drafts are edited, finalized versions are published. Everything else is in the menu. */
function MainAction({ flow, version, versions }: MainActionProps) {
  const canEdit = useHasRole('EDITOR');
  const openEditor = useOpenEditor({ onError: (error) => toast.error(failureText(error)) });
  if (!canEdit) {
    return null;
  }
  if (version.status === 'DRAFT') {
    return (
      <Button
        variant="primary"
        pending={openEditor.isPending}
        onClick={() => openEditor.mutate({ flowId: flow.id, baseVersionId: version.id })}
      >
        Edit
      </Button>
    );
  }
  if (version.id === flow.publishedVersionId || flow.status !== 'ACTIVE') {
    return null;
  }
  const live = versions.find((it) => it.id === flow.publishedVersionId);
  return (
    <Button variant="primary" asChild>
      <Link
        to="/flows/$flowId/compare"
        params={{ flowId: flow.id }}
        search={live ? compareSearch(version, versions, flow) : { to: version.id }}
      >
        {publishLabel(version, live)}
      </Link>
    </Button>
  );
}
