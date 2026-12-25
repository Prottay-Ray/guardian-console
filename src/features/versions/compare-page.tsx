import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { hasAccess } from '@/api/access';
import { hasCode } from '@/api/errors';
import type { Flow, FlowGraph, FlowVersion, VersionDetail, VersionDiff } from '@/api/types';
import { MissingState } from '@/components/query-panel';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { Page, Panel } from '@/components/ui/page';
import { Select, type SelectOption } from '@/components/ui/select';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { environmentsQuery } from '@/features/environments';
import {
  FlowCanvas,
  NO_SELECTION,
  type ChangeMark,
  type FocusRequest,
  type Selection,
} from '@/features/flow-graph';
import {
  BackToFlowsLink,
  effectiveFrom,
  environmentsRunning,
  flowQuery,
  settingsIn,
  versionsQuery,
} from '@/features/flows';
import { useNow } from '@/lib/use-now';
import { PublishDialog } from '@/features/publishing';
import { useServiceNames } from '@/features/services';
import { ChangeList } from './change-list';
import { changeMarks, countingChanges, mergedGraph } from './merged-graph';
import { comparisonQuery, drawnVersionQuery } from './queries';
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
            <MissingState what="flow" />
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
  const canEdit = hasAccess(flow, 'EDITOR') && flow.status === 'ACTIVE';
  const navigate = useNavigate({ from: '/flows/$flowId/compare' });
  const [isPublishing, setPublishing] = useState(false);
  const environments = useQuery(environmentsQuery).data ?? [];
  const now = useNow(5000);
  const noteOf = (version: FlowVersion) =>
    version.status === 'DRAFT'
      ? 'draft'
      : environmentsRunning(flow, environments, version.id)
          .map((environment) => {
            const at = effectiveFrom(
              settingsIn(flow, environment.id).filter((it) => it.versionId === version.id),
            );
            return at && Date.parse(at) > now ? `${environment.name} soon` : environment.name;
          })
          .join(', ') || undefined;
  const detail = useQuery({
    ...drawnVersionQuery(flow.id, to?.id ?? 0),
    enabled: to !== undefined,
  });
  const choose = (search: { from?: number; to?: number }) =>
    void navigate({ search: { from: from?.id, to: to?.id, ...search }, replace: true });
  return (
    <Page
      wide
      title="Compare versions"
      documentTitle={`Compare versions of ${flow.name}`}
      back={<BackToFlowLink flow={flow} />}
      actions={
        canEdit &&
        to?.status === 'FINALIZED' && (
          <Button variant="primary" onClick={() => setPublishing(true)}>
            Publish version {to.version}
          </Button>
        )
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <VersionPicker
          label="From"
          versions={versions}
          noteOf={noteOf}
          value={from}
          emptyLabel="Nothing"
          onChange={(id) => choose({ from: id })}
        />
        <ArrowRight className="mb-2 size-4 text-muted" aria-hidden />
        <VersionPicker
          label="To"
          versions={versions}
          noteOf={noteOf}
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
        <WholeVersion detail={detail.data} />
      ) : (
        <Differences flow={flow} from={from} detail={detail.data} />
      )}
      {isPublishing && to && (
        <PublishDialog
          flow={flow}
          versions={versions}
          start={{ versionId: to.id }}
          onClose={() => setPublishing(false)}
        />
      )}
    </Page>
  );
}

interface VersionPickerProps {
  label: string;
  versions: FlowVersion[];
  /** Says more about a version, such as where it runs. */
  noteOf: (version: FlowVersion) => string | undefined;
  value: FlowVersion | undefined;
  emptyLabel?: string;
  onChange: (id: number | undefined) => void;
}

function VersionPicker(props: VersionPickerProps) {
  const { label, versions, noteOf, value, emptyLabel, onChange } = props;
  const options: SelectOption<number | undefined>[] = versions.map((version) => ({
    value: version.id,
    label: `Version ${version.version}`,
    note: noteOf(version),
  }));
  if (emptyLabel) {
    options.unshift({ value: undefined, label: emptyLabel });
  }
  return (
    <Field label={label} className="w-60">
      {(control) => <Select {...control} value={value?.id} options={options} onChange={onChange} />}
    </Field>
  );
}

function WholeVersion({ detail }: { detail: VersionDetail }) {
  return (
    <>
      <p className="text-muted">
        Compared with nothing, everything in version {detail.version.version} is new.
      </p>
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
  const counting = useMemo(() => countingChanges(detail.graph, diff), [detail.graph, diff]);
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
          counting={counting}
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
