import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { FlaskConical } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { hasAccess } from '@/api/access';
import { tryOutApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import type { Flow, FlowVersion, VersionDetail } from '@/api/types';
import { MissingState } from '@/components/query-panel';
import { CopyField } from '@/components/ui/copy-field';
import { Button } from '@/components/ui/button';
import { Page, Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { textLink } from '@/components/ui/text-link';
import {
  FlowCanvas,
  NO_SELECTION,
  serviceNameOf,
  StageDetails,
  type FocusRequest,
} from '@/features/flow-graph';
import { flowQuery, useOpenEditor, versionsQuery } from '@/features/flows';
import { TryOutPanel, useTryOut } from '@/features/try-out';
import { PublishDialog, VersionActions, VersionBadges } from '@/features/publishing';
import { useServiceNames } from '@/features/services';
import { drawnVersionQuery } from './queries';
import { cn } from '@/lib/cn';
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
  const detail = useQuery(drawnVersionQuery(flowId, versionId));

  const failed = [flow, versions, detail].find((query) => query.isLoadingError);
  if (failed) {
    return (
      <Page title="Version">
        <Panel>
          {hasCode(failed.error, 'NOT_FOUND') ? (
            <MissingState what="version" />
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
  return (
    <LoadedVersion key={versionId} flow={flow.data} versions={versions.data} detail={detail.data} />
  );
}

interface LoadedVersionProps {
  flow: Flow;
  versions: FlowVersion[];
  detail: VersionDetail;
}

function LoadedVersion({ flow, versions, detail: { version, graph } }: LoadedVersionProps) {
  const serviceNames = useServiceNames();
  const [selection, setSelection] = useState(NO_SELECTION);
  const details = useRef<HTMLElement>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const tryOut = useTryOut({
    id: `version ${version.id}`,
    graph,
    revision: version.revision,
    isStored: true,
    send: (attempt, signal) => tryOutApi.inVersion(flow.id, version.id, attempt, signal),
  });
  const selected = graph.stages.find((it) => it.stageKey === selection.stageKeys[0]);
  return (
    <Page
      wide
      documentTitle={`Version ${version.version} of ${flow.name}`}
      title={
        <span className="flex flex-wrap items-center gap-2">
          Version {version.version}
          <VersionBadges flow={flow} version={version} />
        </span>
      }
      back={<BackToFlowLink flow={flow} />}
      actions={
        <>
          {graph.stages.length > 0 && (
            <Button
              aria-expanded={tryOut.isOpen}
              aria-controls="try-out"
              onClick={() => tryOut.setOpen(!tryOut.isOpen)}
            >
              <FlaskConical aria-hidden /> Try it out
            </Button>
          )}
          <MainAction flow={flow} version={version} versions={versions} />
          <VersionActions flow={flow} version={version} versions={versions} />
        </>
      }
    >
      <Panel
        className={cn(
          'grid lg:h-[calc(100dvh-9.5rem)] lg:min-h-120 lg:grid-cols-[1fr_20rem]',
          tryOut.isOpen && 'lg:grid-rows-2',
        )}
      >
        <div className="h-[60dvh] min-h-80 min-w-0 lg:h-auto lg:min-h-0">
          {graph.stages.length === 0 ? (
            <EmptyState title="This version has no stages" />
          ) : (
            <FlowCanvas
              label={`Stages of version ${version.version}`}
              graph={graph}
              serviceNames={serviceNames}
              tries={tryOut.marks}
              selection={selection}
              onSelectionChange={setSelection}
              focus={focus}
              sharesSpace={tryOut.isOpen}
            />
          )}
        </div>
        {tryOut.isOpen && (
          <TryOutPanel
            tryOut={tryOut}
            selectedStageKey={selected?.stageKey}
            onGoTo={(stageKey) => {
              setSelection({ ...NO_SELECTION, stageKeys: [stageKey] });
              setFocus({ stageKey, nonce: Date.now() });
              // On a phone the details are below everything else.
              details.current?.scrollIntoView({ block: 'nearest' });
            }}
            // Without much room, the details are only beside the canvas and not beside the panel.
            className="min-w-0 lg:col-span-2 lg:row-start-2 lg:min-h-0 xl:col-span-1"
          />
        )}
        <aside
          ref={details}
          aria-label="Details"
          className={cn(
            'overflow-y-auto border-t border-line p-5 lg:col-start-2 lg:row-start-1 lg:border-t-0 lg:border-l',
            tryOut.isOpen && 'xl:row-span-2',
          )}
        >
          {selected ? (
            <StageDetails
              graph={graph}
              stage={selected}
              serviceName={serviceNameOf({ serviceNames }, selected.serviceId)}
            />
          ) : (
            <VersionSummary flow={flow} version={version} stageCount={graph.stages.length} />
          )}
        </aside>
      </Panel>
    </Page>
  );
}

interface VersionSummaryProps {
  flow: Flow;
  version: FlowVersion;
  stageCount: number;
}

function VersionSummary({ flow, version, stageCount }: VersionSummaryProps) {
  return (
    <>
      <h2 className="text-base">{plural(stageCount, 'stage')}</h2>
      <p className="mt-1 text-muted">Select a stage to see its settings.</p>
      <dl className="mt-4 flex flex-col gap-3 border-t border-line pt-3">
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
        {version.sharesRequests && (
          <div>
            <dt className="text-xs text-muted">Requests</dt>
            <dd className="mt-0.5 font-medium">Shared with other flows</dd>
            <dd className="text-muted">
              Another flow of this project can allow a request for which this flow has no run.
            </dd>
          </div>
        )}
      </dl>
      {version.randomId && (
        <div className="mt-4 border-t border-line pt-3">
          <CopyField
            label="ID of this version"
            value={version.randomId}
            hint={`The log of a service has it only when the service cannot use this version, or does not have it. A line about a request names the flow instead: Flow "${flow.name}" (ID ${flow.id}).`}
          />
        </div>
      )}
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
  const [isPublishing, setPublishing] = useState(false);
  const openEditor = useOpenEditor({ onError: (error) => toast.error(failureText(error)) });
  if (!hasAccess(flow, 'EDITOR') || flow.status !== 'ACTIVE') {
    return null;
  }
  const isFinalized = version.status === 'FINALIZED';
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
  if (!isFinalized) {
    return null;
  }
  return (
    <>
      <Button variant="primary" onClick={() => setPublishing(true)}>
        Publish version {version.version}
      </Button>
      {isPublishing && (
        <PublishDialog
          flow={flow}
          versions={versions}
          start={{ versionId: version.id }}
          onClose={() => setPublishing(false)}
        />
      )}
    </>
  );
}
