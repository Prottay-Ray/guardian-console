import '@xyflow/react/dist/base.css';
import './flow-canvas.css';
import {
  Background,
  Controls,
  MiniMap,
  NodeChangeset,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeChangeset,
  type SelectionChange,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import type { FlowGraph, Stage } from '@/api/types';
import { useMediaQuery } from '@/lib/use-media-query';
import { ConnectorEdge, STORAGE_LINES, type ConnectorEdgeType } from './connector-edge';
import { EditingContext } from './editing-context';
import { buildEdges, buildNodes, type GraphView } from './elements';
import { NODE_SIZE } from '../model/edits';
import { StageNode, type StageNodeType } from './stage-node';
import { SERVICE_DRAG_TYPE, type CanvasEditing, type Selection } from './types';

const NODE_TYPES = { stage: StageNode };
const EDGE_TYPES = { connector: ConnectorEdge };
// Pixels. The space at the bottom keeps the legend clear of the stages.
const FIT_VIEW = { padding: { top: 32, x: 32, bottom: 96 }, maxZoom: 1 };
const MINIMAP_FROM_STAGES = 12;
const READABLE_ZOOM = 0.7;
const EDGE_SPACE = 24;

export interface FocusRequest {
  stageKey: string;
  /** Changes with every request, so asking for the same stage twice works. */
  nonce: number;
}

interface FlowCanvasProps extends GraphView {
  label: string;
  selection: Selection;
  onSelectionChange: (update: (previous: Selection) => Selection) => void;
  editing?: CanvasEditing | null;
  focus?: FocusRequest | null;
}

export function FlowCanvas(props: FlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <EditingContext value={props.editing ?? null}>
        <Canvas {...props} />
      </EditingContext>
    </ReactFlowProvider>
  );
}

function Canvas({
  label,
  graph,
  serviceNames,
  issues,
  marks,
  selection,
  onSelectionChange,
  editing = null,
  focus = null,
}: FlowCanvasProps) {
  const {
    screenToFlowPosition,
    flowToScreenPosition,
    setCenter,
    getZoom,
    getViewport,
    setViewport,
  } = useReactFlow();
  const container = useRef<HTMLDivElement>(null);
  /** Tells a drag from a step with the arrow keys. */
  const isDragging = useRef(false);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const view = useMemo(
    () => ({ graph, serviceNames, issues, marks }),
    [graph, serviceNames, issues, marks],
  );
  const { nodes, edges, setNodes } = useElements(view);

  const shownNodes = useMemo(() => {
    const keys = new Set(selection.stageKeys);
    return nodes.map((node) => withSelected(node, keys.has(node.id)));
  }, [nodes, selection.stageKeys]);
  const shownEdges = useMemo(() => {
    const ids = new Set(selection.connectorIds);
    return edges.map((edge) => withSelected(edge, ids.has(edge.id)));
  }, [edges, selection.connectorIds]);

  useEffect(() => {
    const stage = focus && graph.stages.find((it) => it.stageKey === focus.stageKey);
    if (!stage || !container.current) {
      return;
    }
    // Moving the canvas costs people their orientation, so it only moves when it has to.
    const { x, y } = centerOf(stage);
    const start = flowToScreenPosition({ x: stage.positionX, y: stage.positionY });
    const end = flowToScreenPosition({ x: 2 * x - stage.positionX, y: 2 * y - stage.positionY });
    const area = container.current.getBoundingClientRect();
    const duration = reducedMotion ? 0 : 200;
    const isPartlyVisible =
      end.x > area.left && start.x < area.right && end.y > area.top && start.y < area.bottom;
    if (!isPartlyVisible || getZoom() < READABLE_ZOOM) {
      void setCenter(x, y, { zoom: Math.max(getZoom(), READABLE_ZOOM), duration });
      return;
    }
    const right = shiftInto(start.x, end.x, area.left, area.right);
    const down = shiftInto(start.y, end.y, area.top, area.bottom);
    if (right !== 0 || down !== 0) {
      const { x: left, y: top, zoom } = getViewport();
      void setViewport({ x: left + right, y: top + down, zoom }, { duration });
    }
    // Only a new request moves the view. Editing the graph must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const onNodesChange = (changes: NodeChangeset<StageNodeType>) => {
    const selected = changes.getByType('select');
    if (selected.length > 0) {
      onSelectionChange((previous) => ({
        ...previous,
        stageKeys: applySelection(previous.stageKeys, selected),
      }));
    }
    const sizes = changes.getByType('dimensions');
    const moves = editing ? changes.getByType('position') : [];
    if (sizes.length + moves.length > 0) {
      // While dragging, positions stay in the canvas. The flow changes once, when the drag ends.
      const local = new NodeChangeset<StageNodeType>([...sizes, ...moves]);
      setNodes((current) => local.applyTo(current));
    }
    isDragging.current ||= moves.some((move) => move.dragging);
    const finished = moves.filter((move) => !move.dragging);
    if (finished.length > 0) {
      const positions = new Map(nodes.map((node) => [node.id, node.position]));
      finished.forEach((move) => {
        if (move.position) {
          positions.set(move.id, move.position);
        }
      });
      editing?.onMove(positions, isDragging.current);
      isDragging.current = false;
    }
  };

  const onEdgesChange = (changes: EdgeChangeset<ConnectorEdgeType>) => {
    const selected = changes.getByType('select');
    if (selected.length > 0) {
      onSelectionChange((previous) => ({
        ...previous,
        connectorIds: applySelection(previous.connectorIds, selected),
      }));
    }
  };

  const onDrop = (event: DragEvent) => {
    const serviceId = Number(event.dataTransfer.getData(SERVICE_DRAG_TYPE));
    if (editing && serviceId > 0) {
      event.preventDefault();
      const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      editing.onDropService(serviceId, point);
    }
  };

  return (
    <div ref={container} className="h-full">
      <ReactFlow
        aria-label={label}
        nodes={shownNodes}
        edges={shownEdges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={({ source, target }) => editing?.onConnect(source, target)}
        onDragOver={(event) => {
          if (editing && event.dataTransfer.types.includes(SERVICE_DRAG_TYPE)) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={onDrop}
        nodesDraggable={editing !== null}
        nodesConnectable={editing !== null}
        // The editor deletes, so that it can offer to undo it.
        deleteKeyCode={null}
        connectionRadius={40}
        // Selecting a stage must not lift its connectors above their own labels.
        zIndexMode="manual"
        fitView
        fitViewOptions={FIT_VIEW}
        minZoom={0.15}
        maxZoom={1.5}
        panOnScroll
        onlyRenderVisibleElements={graph.stages.length > 60}
      >
        <Background gap={20} size={1.5} color="var(--line-medium)" />
        <Controls showInteractive={false} fitViewOptions={FIT_VIEW} position="bottom-right" />
        {graph.stages.length >= MINIMAP_FROM_STAGES && (
          <MiniMap pannable zoomable position="top-right" nodeColor="var(--line-strong)" />
        )}
        {graph.connectors.length > 0 && (
          <Panel position="bottom-left">
            <StorageLegend graph={graph} />
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}

/** The smallest move that brings a range into an area, or 0 when it is already there. */
function shiftInto(start: number, end: number, areaStart: number, areaEnd: number): number {
  if (start < areaStart) {
    return areaStart - start + EDGE_SPACE;
  }
  return end > areaEnd ? areaEnd - end - EDGE_SPACE : 0;
}

function centerOf({ positionX, positionY }: Stage): { x: number; y: number } {
  return { x: positionX + NODE_SIZE.width / 2, y: positionY + NODE_SIZE.height / 2 };
}

/** Nodes follow the graph, but keep positions of a drag that has not finished yet. */
function useElements(view: GraphView) {
  const [state, setState] = useState(() => ({
    view,
    nodes: buildNodes(view, []),
    edges: buildEdges(view, []),
  }));
  let current = state;
  if (state.view !== view) {
    current = {
      view,
      nodes: buildNodes(view, state.nodes),
      edges: buildEdges(view, state.edges),
    };
    setState(current);
  }
  const setNodes = (update: (nodes: StageNodeType[]) => StageNodeType[]) =>
    setState((previous) => ({ ...previous, nodes: update(previous.nodes) }));
  return { nodes: current.nodes, edges: current.edges, setNodes };
}

function withSelected<T extends { selected?: boolean }>(element: T, selected: boolean): T {
  return (element.selected ?? false) === selected ? element : { ...element, selected };
}

function applySelection(
  previous: readonly string[],
  changes: readonly SelectionChange[],
): string[] {
  const next = new Set(previous);
  changes.forEach(({ id, selected }) => (selected ? next.add(id) : next.delete(id)));
  return [...next];
}

const LEGEND = [
  { key: 'CLIENT', label: 'Context in cookie' },
  { key: 'SERVER', label: 'Context in Redis' },
  { key: 'NONE', label: 'Storage not set' },
] as const;

function StorageLegend({ graph }: { graph: FlowGraph }) {
  const connected = new Set(graph.connectors.map((it) => it.fromStageKey));
  const used = new Set(
    graph.stages
      .filter((stage) => connected.has(stage.stageKey))
      .map((stage) => stage.contextStoragePolicy ?? 'NONE'),
  );
  return (
    <ul className="flex flex-col gap-x-4 gap-y-0.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs whitespace-nowrap text-muted shadow-raised sm:flex-row">
      {LEGEND.filter((it) => used.has(it.key)).map((it) => (
        <li key={it.key} className="flex items-center gap-1.5">
          <svg width="22" height="4" aria-hidden>
            <line
              x1="0"
              x2="22"
              y1="2"
              y2="2"
              strokeWidth="2"
              style={{
                stroke: STORAGE_LINES[it.key].color,
                strokeDasharray: STORAGE_LINES[it.key].dash,
              }}
            />
          </svg>
          {it.label}
        </li>
      ))}
    </ul>
  );
}
