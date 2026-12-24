import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { CircleAlert, Plus, Server, TriangleAlert } from 'lucide-react';
import { memo } from 'react';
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
import type { ChangeMark, IssueCounts } from './types';

export interface StageNodeData extends Record<string, unknown> {
  stage: Stage;
  role: StageRole;
  serviceName: string;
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
  const { stage, role, serviceName, errors, mark } = data;
  const roleLabel = ROLE_LABELS[role];
  const issues = issueText(data);
  const IssueIcon = errors > 0 ? CircleAlert : TriangleAlert;
  return (
    <div
      style={NODE_SIZE}
      className={cn(
        'group flex flex-col justify-center gap-0.5 rounded-lg border border-line-medium bg-surface px-3 text-left shadow-raised transition-shadow hover:shadow-floating',
        mark && MARKS[mark].className,
        errors > 0 && 'border-danger',
        selected && 'border-accent shadow-floating ring-1 ring-accent',
      )}
    >
      <Handle type="target" position={Position.Top} isConnectable={editing !== null} />
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            'min-w-0 flex-1 truncate font-semibold text-ink',
            !stage.name && 'text-muted',
          )}
        >
          {nameOf(stage)}
        </span>
        {roleLabel && !mark && <Badge>{roleLabel}</Badge>}
        {mark && <Badge tone={MARKS[mark].tone}>{MARKS[mark].label}</Badge>}
        {issues && (
          <span title={issues}>
            <IssueIcon
              className={cn('size-4', errors > 0 ? 'text-danger' : 'text-warning')}
              aria-hidden
            />
          </span>
        )}
      </div>
      <RequestLine matcher={stage.identifier?.requestMatcher ?? null} />
      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
        <Server className="size-3 shrink-0" aria-hidden />
        <span className="truncate">{serviceName}</span>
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
