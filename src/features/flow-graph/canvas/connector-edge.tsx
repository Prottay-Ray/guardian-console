import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { Plus } from 'lucide-react';
import { memo } from 'react';
import type { Connector, StoragePolicy } from '@/api/types';
import { cn } from '@/lib/cn';
import { known } from '@/lib/known';
import { NODE_SIZE } from '../model/edits';
import { useCanvasEditing } from './editing-context';
import type { ChangeMark } from './types';

export interface ConnectorEdgeData extends Record<string, unknown> {
  connector: Connector;
  /** The names of both stages, for people who cannot see where the connector is. */
  between: string;
  storage: StoragePolicy | null;
  label: string | null;
  mark: Exclude<ChangeMark, 'changed'> | null;
  labelAt: LabelPlace;
}

/** Branches share the line near one end, so the label goes to the end that they do not share. */
export type LabelPlace = 'source' | 'target' | 'middle';

export type ConnectorEdgeType = Edge<ConnectorEdgeData, 'connector'>;

/** Line style and color both show where the run is kept, so color is never the only sign. */
export const STORAGE_LINES: Record<
  StoragePolicy | 'NONE',
  { color: string; dash: string | undefined }
> = {
  CLIENT: { color: 'var(--client-side)', dash: '6 4' },
  SERVER: { color: 'var(--server-side)', dash: undefined },
  NONE: { color: 'var(--line-strong)', dash: '1 4' },
};

function lineOf(storage: StoragePolicy | null) {
  return known(STORAGE_LINES, storage ?? 'NONE') ?? STORAGE_LINES.NONE;
}

const MARK_COLORS = { added: 'var(--success)', removed: 'var(--danger)' } as const;
const LOOP_REACH = 30;
/** Keeps the arrowhead clear of the handle that stages have while they can be connected. */
const HANDLE_CLEARANCE = 6;

export function lineColor({ mark, storage }: Pick<ConnectorEdgeData, 'mark' | 'storage'>): string {
  return mark ? MARK_COLORS[mark] : lineOf(storage).color;
}

export const ConnectorEdge = memo(function ConnectorEdge(props: EdgeProps<ConnectorEdgeType>) {
  const { data, selected, markerEnd } = props;
  const editing = useCanvasEditing();
  if (!data) {
    return null;
  }
  const { connector, storage, label, mark, labelAt } = data;
  const isLoop = connector.fromStageKey === connector.toStageKey;
  const canInsert = editing !== null && !isLoop;
  const { path, x, y } = isLoop
    ? loopPath(props)
    : stepPath(props, labelAt, editing ? HANDLE_CLEARANCE : 0);
  const line = lineOf(storage);
  return (
    <>
      <BaseEdge
        path={path}
        markerEnd={markerEnd}
        interactionWidth={24}
        style={{
          stroke: lineColor(data),
          strokeWidth: selected ? 3 : 1.75,
          strokeDasharray: line.dash,
          strokeLinecap: line.dash === '1 4' ? 'round' : undefined,
          opacity: mark === 'removed' ? 0.6 : 1,
        }}
      />
      <EdgeLabelRenderer>
        <div
          className={cn(
            'pointer-events-auto absolute flex h-6 items-center rounded-full text-xs whitespace-nowrap',
            (label ?? canInsert) && 'border border-line-medium bg-surface shadow-raised',
            selected ? 'border-accent text-ink' : 'text-muted',
          )}
          style={{
            transform: `translate(${isLoop ? '0' : '-50%'}, -50%) translate(${x}px, ${y}px)`,
          }}
        >
          {label && <span className={cn('pl-2.5', canInsert ? 'pr-1' : 'pr-2.5')}>{label}</span>}
          {canInsert && (
            <button
              type="button"
              aria-label={`Add a stage between ${data.between}`}
              title="Add a stage here"
              onClick={(event) => {
                event.stopPropagation();
                editing.onInsert(connector);
              }}
              className="nodrag nopan flex size-5.5 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink hover:text-surface"
            >
              <Plus className="size-3" aria-hidden />
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});

interface EdgeShape {
  path: string;
  x: number;
  y: number;
}

function stepPath(
  props: EdgeProps<ConnectorEdgeType>,
  labelAt: LabelPlace,
  clearance: number,
): EdgeShape {
  const targetY = props.targetY - clearance;
  const [path, x, y] = getSmoothStepPath({ ...props, targetY, borderRadius: 10 });
  const pointsDown = props.targetY > props.sourceY;
  if (!pointsDown || labelAt === 'middle') {
    return { path, x, y };
  }
  return { path, x: labelAt === 'source' ? props.sourceX : props.targetX, y };
}

/** A loop on the right side of the stage. React Flow gives the positions of its two handles. */
function loopPath({ sourceX, sourceY, targetY }: EdgeProps<ConnectorEdgeType>): EdgeShape {
  const right = sourceX + NODE_SIZE.width / 2;
  const middle = (sourceY + targetY) / 2;
  const top = middle - 16;
  const bottom = middle + 16;
  const reach = right + LOOP_REACH;
  const path = `M ${right} ${bottom} H ${reach - 8} Q ${reach} ${bottom} ${reach} ${bottom - 8} V ${top + 8} Q ${reach} ${top} ${reach - 8} ${top} H ${right + 2}`;
  return { path, x: reach + 6, y: middle };
}
