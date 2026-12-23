import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { hasCode } from '@/api/errors';
import type { Flow, FlowGraph, FlowVersion, VersionDetail, VersionDiff } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Field, NativeSelect } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { useHasRole } from '@/features/auth';
import {
  FlowCanvas,
  NO_SELECTION,
  type ChangeMark,
  type FocusRequest,
  type Selection,
} from '@/features/flow-graph';
import { BackToFlowsLink, flowQuery, publishLabel, versionsQuery } from '@/features/flows';
import { useServiceNames } from '@/features/services';
import { ChangeList } from './change-list';
import { changeMarks, mergedGraph } from './merged-graph';
import { PublishDialog } from './publish-dialog';
import { comparisonQuery, versionQuery } from './queries';
import { BackToFlowLink } from './version-page';

export function ComparePage() {
  const { flowId } = useParams({ from: '/signed-in/layout/flows/$flowId/compare' });
  const search = useSearch({ from: '/signed-in/layout/flows/$flowId/compare' });
  const flow = useQuery(flowQuery(flowId));
  const versions = useQuery(versionsQuery(flowId));
  const failed = [flow, versions].find((query) => query.isLoadingError);
  if (failed) {
    return (
      <Page title="Compare versions" back={<BackToFlowsLink />}>
        <Panel>
          {hasCode(failed.error, 'NOT_FOUND') ? (
            <EmptyState title="This flow does not exist">The link may be wrong.</EmptyState>
          ) : (
            <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
          )}
        </Panel>
      </Page>
    );
  }
  if (!flow.data || !versions.data) {
    return (
      <Page title="Compare versions" back={<BackToFlowsLink />}>
        <Panel>
          <LoadingRows />
        </Panel>
      </Page>
    );
  }
  return (
    <Comparison
      flow={flow.data}
      versions={versions.data}
      from={versions.data.find((it) => it.id === search.from)}
      to={versions.data.find((it) => it.id === search.to) ?? versions.data[0]}
    />
  );
}

interface ComparisonProps {
  flow: Flow;
  versions: FlowVersion[];
  from: FlowVersion | undefined;
  to: FlowVersion | undefined;
}

function Comparison({ flow, versions, from, to }: ComparisonProps) {
  const canEdit = useHasRole('EDITOR');
  const navigate = useNavigate({ from: '/flows/$flowId/compare' });
  const [isPublishing, setPublishing] = useState(false);
  const live = versions.find((it) => it.id === flow.publishedVersionId);
  const detail = useQuery({ ...versionQuery(flow.id, to?.id ?? 0), enabled: to !== undefined });
  const canPublish =
    canEdit && to?.status === 'FINALIZED' && to.id !== live?.id && flow.status === 'ACTIVE';
  const choose = (search: { from?: number; to?: number }) =>
    void navigate({ search: { from: from?.id, to: to?.id, ...search }, replace: true });
  return (
    <Page
      wide
      title="Compare versions"
      documentTitle={`Compare versions of ${flow.name}`}
      back={<BackToFlowLink flow={flow} />}
      actions={
        canPublish && (
          <Button variant="primary" disabled={!detail.data} onClick={() => setPublishing(true)}>
            {publishLabel(to, live)}
          </Button>
        )
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <VersionPicker
          label="From"
          versions={versions}
          live={live}
          value={from}
          emptyLabel="Nothing"
          onChange={(id) => choose({ from: id })}
        />
        <ArrowRight className="mb-2 size-4 text-muted" aria-hidden />
        <VersionPicker
          label="To"
          versions={versions}
          live={live}
          value={to}
          onChange={(id) => choose({ to: id })}
        />
      </div>
      {to?.status === 'DRAFT' && canEdit && (
        <Notice>Version {to.version} is a draft. Finalize it in the editor to publish it.</Notice>
      )}
      {detail.isLoadingError ? (
        <Panel>
          <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
        </Panel>
      ) : !detail.data ? (
        <Panel>
          <LoadingRows />
        </Panel>
      ) : from === undefined ? (
        <WholeVersion detail={detail.data} isFirstPublish={live === undefined} />
      ) : (
        <Differences flow={flow} from={from} detail={detail.data} />
      )}
      {isPublishing && detail.data && (
        <PublishDialog
          flow={flow}
          live={live}
          detail={detail.data}
          onClose={() => setPublishing(false)}
        />
      )}
    </Page>
  );
}

interface VersionPickerProps {
  label: string;
  versions: FlowVersion[];
  live: FlowVersion | undefined;
  value: FlowVersion | undefined;
  emptyLabel?: string;
  onChange: (id: number | undefined) => void;
}

function VersionPicker({ label, versions, live, value, emptyLabel, onChange }: VersionPickerProps) {
  const noteOf = (version: FlowVersion) =>
    version.id === live?.id ? ' (live)' : version.status === 'DRAFT' ? ' (draft)' : '';
  return (
    <Field label={label} className="w-44">
      {(control) => (
        <NativeSelect
          {...control}
          value={value?.id ?? ''}
          onChange={(event) => onChange(Number(event.target.value) || undefined)}
        >
          {emptyLabel && <option value="">{emptyLabel}</option>}
          {versions.map((version) => (
            <option key={version.id} value={version.id}>
              Version {version.version}
              {noteOf(version)}
            </option>
          ))}
        </NativeSelect>
      )}
    </Field>
  );
}

function WholeVersion({
  detail,
  isFirstPublish,
}: {
  detail: VersionDetail;
  isFirstPublish: boolean;
}) {
  return (
    <>
      {isFirstPublish && (
        <p className="text-muted">
          No version is live yet, so everything in version {detail.version.version} is new.
        </p>
      )}
      <Panel>
        <div className="h-[70dvh] min-h-120">
          <ChangeCanvas graph={detail.graph} />
        </div>
      </Panel>
    </>
  );
}

function Differences({
  flow,
  from,
  detail,
}: {
  flow: Flow;
  from: FlowVersion;
  detail: VersionDetail;
}) {
  const diff = useQuery(comparisonQuery(flow.id, from.id, detail.version.id));
  if (diff.isPending) {
    return (
      <Panel>
        <LoadingRows />
      </Panel>
    );
  }
  if (diff.isLoadingError) {
    return (
      <Panel>
        <ErrorState error={diff.error} onRetry={() => void diff.refetch()} />
      </Panel>
    );
  }
  return (
    <ChangesView key={`${from.id}-${detail.version.id}`} {...{ from, detail }} diff={diff.data} />
  );
}

function ChangesView({
  from,
  detail,
  diff,
}: {
  from: FlowVersion;
  detail: VersionDetail;
  diff: VersionDiff;
}) {
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const graph = useMemo(() => mergedGraph(detail.graph, diff), [detail.graph, diff]);
  const marks = useMemo(() => changeMarks(diff), [diff]);
  return (
    <Panel className="grid lg:h-[calc(100dvh-17rem)] lg:min-h-120 lg:grid-cols-[1fr_28rem]">
      <div className="h-[60dvh] min-h-120 lg:h-auto lg:min-h-0">
        <ChangeCanvas
          graph={graph}
          marks={marks}
          selection={selection}
          onSelectionChange={setSelection}
          focus={focus}
        />
      </div>
      <div className="overflow-y-auto border-t border-line p-5 lg:border-t-0 lg:border-l">
        <ChangeList
          diff={diff}
          from={from}
          to={detail.version}
          graph={graph}
          selectedKey={selection.stageKeys[0]}
          onSelect={(stageKey) => {
            setSelection({ stageKeys: [stageKey], connectorIds: [] });
            setFocus({ stageKey, nonce: (focus?.nonce ?? 0) + 1 });
          }}
        />
      </div>
    </Panel>
  );
}

function ChangeCanvas({
  graph,
  marks,
  selection = NO_SELECTION,
  onSelectionChange = () => undefined,
  focus = null,
}: {
  graph: FlowGraph;
  marks?: ReadonlyMap<string, ChangeMark>;
  selection?: Selection;
  onSelectionChange?: (update: (previous: Selection) => Selection) => void;
  focus?: FocusRequest | null;
}) {
  const serviceNames = useServiceNames();
  return (
    <div className="h-full">
      <FlowCanvas
        label="Stages with their changes"
        graph={graph}
        serviceNames={serviceNames}
        marks={marks}
        selection={selection}
        onSelectionChange={onSelectionChange}
        focus={focus}
      />
    </div>
  );
}
