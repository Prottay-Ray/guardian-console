import '@xyflow/react/dist/base.css';
import './flow-canvas.css';
import {
  Background,
  Controls,
  MiniMap,
  NodeChangeset,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type EdgeChangeset,
  type SelectionChange,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMediaQuery } from '@/lib/use-media-query';
import { ConnectorEdge, type ConnectorEdgeType } from './connector-edge';
import { EditingContext } from './editing-context';
import { buildEdges, buildNodes, type GraphView } from './elements';
import { StageNode, type StageNodeType } from './stage-node';
import { StorageLegend } from './storage-legend';
import type { CanvasEditing, Selection } from './types';
import { useBoardActions } from './use-board-actions';
import { useCenteredOnResize } from './use-centered-on-resize';
import { useFocusedStage, type FocusRequest } from './use-focused-stage';
import { useReadableStart } from './use-readable-start';

const NODE_TYPES = { stage: StageNode };
const EDGE_TYPES = { connector: ConnectorEdge };
// Pixels. The space on the right keeps the stages clear of the zoom buttons.
const FIT_VIEW = { padding: { top: 32, left: 32, right: 64, bottom: 32 }, maxZoom: 1 };
const MINIMAP_FROM_STAGES = 12;

interface FlowCanvasProps extends GraphView {
  label: string;
  selection: Selection;
  onSelectionChange: (update: (previous: Selection) => Selection) => void;
  editing?: CanvasEditing | null;
  focus?: FocusRequest | null;
  /** Something below takes space from the canvas, so it shows the whole flow in what is left. */
  sharesSpace?: boolean;
  /** Opens a long flow at its first stage, where the whole of it would be too small to read. */
  startsReadable?: boolean;
  /** Controls that lie on the canvas, but not on the legend below it. */
  children?: ReactNode;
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
  tries,
  health,
  selection,
  onSelectionChange,
  editing = null,
  focus = null,
  sharesSpace = false,
  startsReadable = false,
  children,
}: FlowCanvasProps) {
  const { fitView } = useReactFlow();
  const boardActions = useBoardActions(editing);
  const container = useRef<HTMLDivElement>(null);
  /** Tells a drag from a step with the arrow keys. */
  const isDragging = useRef(false);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const view = useMemo(
    () => ({ graph, serviceNames, issues, marks, tries, health }),
    [graph, serviceNames, issues, marks, tries, health],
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

  useFocusedStage(container, { focus, graph, reducedMotion });
  useReadableStart(container, { isEnabled: startsReadable, nodes, fit: FIT_VIEW });
  useCenteredOnResize(container);

  useEffect(() => {
    const area = container.current;
    if (!sharesSpace || !area) {
      return;
    }
    let height: number | null = null;
    const observer = new ResizeObserver(() => {
      // Settings that open beside the canvas only change its width, and must not move the view.
      if (area.clientHeight !== height) {
        height = area.clientHeight;
        void fitView({ ...FIT_VIEW, duration: reducedMotion ? 0 : 200 });
      }
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [sharesSpace, fitView, reducedMotion]);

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

  return (
    <div className="flex h-full flex-col">
      <div ref={container} className="relative min-h-0 flex-1">
        <ReactFlow
          aria-label={label}
          nodes={shownNodes}
          edges={shownEdges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={({ source, target }) => editing?.onConnect(source, target)}
          {...boardActions}
          // Building needs the double click. The buttons and the wheel zoom.
          zoomOnDoubleClick={editing === null}
          nodesDraggable={editing !== null}
          nodesConnectable={editing !== null}
          // The editor deletes, so that it can offer to undo it.
          deleteKeyCode={null}
          connectionRadius={40}
          // Selecting a stage must not lift its connectors above their own labels.
          zIndexMode="manual"
          fitView={!startsReadable}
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
        </ReactFlow>
        {children}
      </div>
      {/* Below the canvas and not on it, where it would hide stages. */}
      {graph.connectors.length > 0 && (
        <StorageLegend graph={graph} showsOnce={nodes.some((node) => node.data.countsOnce)} />
      )}
    </div>
  );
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
