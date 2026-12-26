import type { ReactNode } from 'react';
import type { Connector, FlowGraph, FlowVersion, VersionDiff } from '@/api/types';
import { Badge } from '@/components/ui/badge';
import { TextButton } from '@/components/ui/text-link';
import { ExpressionText, nameOf } from '@/features/flow-graph';
import { useServiceNames } from '@/features/services';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { fieldInWords, known } from '@/lib/known';
import type { CountingChanges } from './merged-graph';
import { fieldChanges, onlyMoved, type FieldChange } from './stage-changes';

export function summarize(diff: VersionDiff): string {
  const changed = diff.changedStages.filter((change) => !onlyMoved(change)).length;
  const parts = [
    [diff.addedStages.length, 'stage', 'added'],
    [diff.removedStages.length, 'stage', 'removed'],
    [changed, 'stage', 'changed'],
    [diff.addedConnectors.length, 'connector', 'added'],
    [diff.removedConnectors.length, 'connector', 'removed'],
    [diff.changedSettings.length, 'flow setting', 'changed'],
  ] as const;
  const shown = parts
    .filter(([count]) => count > 0)
    .map(([count, noun, verb]) => `${plural(count, noun)} ${verb}`);
  return shown.length > 0 ? shown.join(', ') : 'Both versions behave the same';
}

interface ChangeListProps {
  diff: VersionDiff;
  counting: CountingChanges;
  from: FlowVersion;
  to: FlowVersion;
  /** Contains the stages of both versions. */
  graph: FlowGraph;
  selectedKey: string | undefined;
  onSelect: (stageKey: string) => void;
}

export function ChangeList(props: ChangeListProps) {
  const { diff, counting, from, to, graph, selectedKey, onSelect } = props;
  const serviceNames = useServiceNames();
  const changed = diff.changedStages.filter((change) => !onlyMoved(change));
  const movedCount = diff.changedStages.filter(onlyMoved).length;
  const stageName = (key: string) => {
    const stage = graph.stages.find((it) => it.stageKey === key);
    return stage ? nameOf(stage) : 'Unknown stage';
  };
  const connectorName = (it: Connector) =>
    it.fromStageKey === it.toStageKey
      ? `${stageName(it.fromStageKey)} repeats`
      : `${stageName(it.fromStageKey)} to ${stageName(it.toStageKey)}`;
  return (
    <>
      <h2 className="text-base font-medium">{summarize(diff)}</h2>
      {counting.noLongerOnce.length > 0 && (
        <p className="mt-2">
          Can now be repeated by sending an older state again: {counting.noLongerOnce.join(', ')}
        </p>
      )}
      {counting.nowOnce.length > 0 && (
        <p className="mt-2">Now counts exactly once: {counting.nowOnce.join(', ')}</p>
      )}
      {diff.changedSettings.length > 0 && (
        <Entry title="Flow settings" badge={<Badge tone="warning">Changed</Badge>}>
          <Fields changes={settingChanges(diff.changedSettings, from, to)} />
        </Entry>
      )}
      {diff.addedStages.map((stage) => (
        <Entry
          key={stage.stageKey}
          title={nameOf(stage)}
          badge={<Badge tone="success">Added</Badge>}
          isSelected={stage.stageKey === selectedKey}
          onSelect={() => onSelect(stage.stageKey)}
        />
      ))}
      {diff.removedStages.map((stage) => (
        <Entry
          key={stage.stageKey}
          title={nameOf(stage)}
          badge={<Badge tone="danger">Removed</Badge>}
          isSelected={stage.stageKey === selectedKey}
          onSelect={() => onSelect(stage.stageKey)}
        />
      ))}
      {changed.map((change) => (
        <Entry
          key={change.stageKey}
          title={nameOf(change.to)}
          badge={<Badge tone="warning">Changed</Badge>}
          isSelected={change.stageKey === selectedKey}
          onSelect={() => onSelect(change.stageKey)}
        >
          <Fields changes={fieldChanges(change, serviceNames)} />
        </Entry>
      ))}
      {diff.addedConnectors.map((it) => (
        <Entry
          key={`added ${it.fromStageKey} ${it.toStageKey}`}
          title={connectorName(it)}
          badge={<Badge tone="success">Connector added</Badge>}
        />
      ))}
      {diff.removedConnectors.map((it) => (
        <Entry
          key={`removed ${it.fromStageKey} ${it.toStageKey}`}
          title={connectorName(it)}
          badge={<Badge tone="danger">Connector removed</Badge>}
        />
      ))}
      {movedCount > 0 && (
        <p className="mt-3 border-t border-line pt-3 text-muted">
          {plural(movedCount, 'stage')} only moved on the canvas.
        </p>
      )}
    </>
  );
}

interface EntryProps {
  title: string;
  badge: ReactNode;
  isSelected?: boolean;
  onSelect?: () => void;
  children?: ReactNode;
}

function Entry({ title, badge, isSelected = false, onSelect, children }: EntryProps) {
  return (
    <section className="mt-3 border-t border-line pt-3">
      <div className="flex items-start gap-2">
        <h3 className="min-w-0 flex-1 break-words">
          {onSelect ? (
            <TextButton
              variant="title"
              aria-pressed={isSelected}
              onClick={onSelect}
              className={cn(isSelected && 'text-accent')}
            >
              {title}
            </TextButton>
          ) : (
            title
          )}
        </h3>
        {badge}
      </div>
      {children}
    </section>
  );
}

// The sign sits in its own column, so a long value wraps beside it.
const changeStyles =
  'relative rounded py-0.5 pr-1.5 pl-5 wrap-anywhere no-underline before:absolute before:left-1.5 before:font-mono';

function Fields({ changes }: { changes: FieldChange[] }) {
  return (
    <dl className="mt-2 flex flex-col gap-2">
      {changes.map((change) => (
        <div key={change.label}>
          <dt className="text-xs text-muted">{change.label}</dt>
          <dd className={cn('mt-0.5 flex flex-col gap-0.5', change.isCode && 'font-mono text-xs')}>
            <del
              className={cn(changeStyles, 'bg-danger-soft before:text-danger before:content-["−"]')}
            >
              <span className="sr-only">Before: </span>
              {change.isCode ? <ExpressionText source={change.from} /> : change.from}
            </del>
            <ins
              className={cn(
                changeStyles,
                'bg-success-soft before:text-success before:content-["+"]',
              )}
            >
              <span className="sr-only">After: </span>
              {change.isCode ? <ExpressionText source={change.to} /> : change.to}
            </ins>
          </dd>
        </div>
      ))}
    </dl>
  );
}

const SETTINGS: Record<string, { label: string; isOn: (version: FlowVersion) => boolean }> = {
  contextPropagationEnabled: {
    label: 'Pass context between stages',
    isOn: (version) => version.contextPropagationEnabled,
  },
  sharesRequests: {
    label: 'Share requests with other flows',
    isOn: (version) => version.sharesRequests,
  },
};

function settingChanges(fields: string[], from: FlowVersion, to: FlowVersion): FieldChange[] {
  return fields.map((field) => {
    const setting = known(SETTINGS, field);
    const show = (version: FlowVersion) =>
      setting ? (setting.isOn(version) ? 'On' : 'Off') : 'Not known to this console';
    return {
      label: setting?.label ?? fieldInWords(field),
      isCode: false,
      from: show(from),
      to: show(to),
    };
  });
}
