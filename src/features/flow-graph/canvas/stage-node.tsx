import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { CircleAlert, Plus, Server, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
import { memo, useState } from 'react';
import type { Stage } from '@/api/types';
import { Badge, type Tone } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { summarizeMatcher } from '../expressions/matcher';
import { NODE_SIZE } from '../model/edits';
import { nameOf } from '../model/stage';
import type { StageRole } from '../model/topology';
import { RequestLine } from '../request-line';
import { useCanvasEditing } from './editing-context';
import { StageName } from './stage-name';
import { StageService } from './stage-service';
import type { ChangeMark, IssueCounts } from './types';

export interface StageNodeData extends Record<string, unknown> {
  stage: Stage;
  role: StageRole;
  serviceName: string;
  countsOnce: boolean;
  errors: number;
  warnings: number;
  mark: ChangeMark | null;
}

export type StageNodeType = Node<StageNodeData, 'stage'>;

const ROLE_LABELS: Record<StageRole, string | null> = {
  start: 'Start',
  middle: null,
  end: 'End',
  unconnected: 'Not connected',
};

const MARKS: Record<ChangeMark, { label: string; tone: Tone; className: string }> = {
  added: { label: 'Added', tone: 'success', className: 'border-success' },
  removed: { label: 'Removed', tone: 'danger', className: 'border-danger border-dashed' },
  changed: { label: 'Changed', tone: 'warning', className: 'border-warning' },
};

export function describeStage(data: StageNodeData): string {
  return [
    nameOf(data.stage),
    ROLE_LABELS[data.role],
    summarizeMatcher(data.stage.identifier?.requestMatcher ?? null) ?? 'request not set',
    data.serviceName,
    data.countsOnce && 'counts exactly once',
    data.mark && MARKS[data.mark].label,
    issueText(data),
  ]
    .filter(Boolean)
    .join(', ');
}

function issueText({ errors, warnings }: IssueCounts): string | null {
  const parts = [
    errors > 0 ? plural(errors, 'problem') : null,
    warnings > 0 ? plural(warnings, 'warning') : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

export const StageNode = memo(function StageNode({ data, selected }: NodeProps<StageNodeType>) {
  const editing = useCanvasEditing();
  // Only a stage that was just added is selected from the start.
  const [isNew] = useState(selected);
  const { stage, role, serviceName, countsOnce, errors, mark } = data;
  const roleLabel = ROLE_LABELS[role];
  const issues = issueText(data);
  return (
    <div
      style={NODE_SIZE}
      className={cn(
        'group flex flex-col justify-center gap-1.5 rounded-lg border border-line-medium bg-surface px-3 text-left shadow-raised transition-shadow hover:shadow-floating',
        mark && MARKS[mark].className,
        errors > 0 && 'border-danger',
        selected && 'border-accent shadow-floating ring-1 ring-accent',
        isNew && 'animate-pop',
      )}
    >
      <Handle type="target" position={Position.Top} isConnectable={editing !== null} />
      <div className="flex h-6 items-center gap-1">
        <StageName
          stage={stage}
          onRename={
            editing && selected ? (name) => editing.onRename(stage.stageKey, name) : undefined
          }
        />
        {mark && <Badge tone={MARKS[mark].tone}>{MARKS[mark].label}</Badge>}
        {issues && <IssueMark stage={stage} text={issues} isError={errors > 0} />}
        {editing && (
          <button
            type="button"
            aria-label={`Delete ${nameOf(stage)}`}
            title="Delete this stage"
            onClick={(event) => {
              event.stopPropagation();
              editing.onRemove(stage.stageKey);
            }}
            className="nodrag nopan -mr-1.5 flex size-6 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="size-3.5" aria-hidden />
          </button>
        )}
      </div>
      <RequestLine matcher={stage.identifier?.requestMatcher ?? null} />
      <div className="flex h-6 items-center gap-1.5 text-xs text-muted">
        <Server className="size-3 shrink-0" aria-hidden />
        <StageService stage={stage} name={serviceName} />
        {countsOnce && (
          <span title="Counts exactly once">
            <ShieldCheck className="size-3.5" aria-hidden />
          </span>
        )}
        {roleLabel && !mark && <Badge>{roleLabel}</Badge>}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={editing !== null} />
      {editing && (
        <button
          type="button"
          aria-label={`Add a stage after ${nameOf(stage)}`}
          title="Add a stage after this one"
          onClick={(event) => {
            event.stopPropagation();
            editing.onAddAfter(stage.stageKey);
          }}
          className={cn(
            'nodrag nopan absolute right-3 -bottom-3 flex size-6 items-center justify-center rounded-full bg-ink text-surface opacity-0 shadow-raised transition-opacity group-hover:opacity-100 focus-visible:opacity-100',
            selected && 'opacity-100',
          )}
        >
          <Plus className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
});

interface IssueMarkProps {
  stage: Stage;
  /** Such as "2 problems, 1 warning". */
  text: string;
  isError: boolean;
}

function IssueMark({ stage, text, isError }: IssueMarkProps) {
  const editing = useCanvasEditing();
  const Icon = isError ? CircleAlert : TriangleAlert;
  const icon = <Icon className="size-4" aria-hidden />;
  const color = isError ? 'text-danger' : 'text-warning';
  if (!editing) {
    return (
      <span title={text} className={color}>
        {icon}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={`${text} in ${nameOf(stage)}`}
      title={`Show ${text}`}
      onClick={() => editing.onShowIssues(stage.stageKey)}
      className={cn(
        'nodrag nopan flex size-6 shrink-0 items-center justify-center rounded transition-colors',
        color,
        isError ? 'hover:bg-danger-soft' : 'hover:bg-warning-soft',
      )}
    >
      {icon}
    </button>
  );
}
