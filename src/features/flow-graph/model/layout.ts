import { graphlib, layout } from '@dagrejs/dagre';
import type { FlowGraph } from '@/api/types';
import { COLUMN_GAP, moveStages, NODE_SIZE, ROW_GAP, type Positions } from './edits';

/** Arranges the stages from top to bottom along the connectors. */
export function tidyPositions(graph: FlowGraph): Positions {
  const layoutGraph = new graphlib.Graph();
  layoutGraph.setGraph({ rankdir: 'TB', nodesep: COLUMN_GAP, ranksep: ROW_GAP });
  layoutGraph.setDefaultEdgeLabel(() => ({}));
  graph.stages.forEach((stage) => layoutGraph.setNode(stage.stageKey, { ...NODE_SIZE }));
  graph.connectors
    .filter((it) => it.fromStageKey !== it.toStageKey)
    .forEach((it) => layoutGraph.setEdge(it.fromStageKey, it.toStageKey));
  layout(layoutGraph);
  return new Map(
    graph.stages.map((stage) => {
      const node = layoutGraph.node(stage.stageKey) as { x: number; y: number };
      return [
        stage.stageKey,
        { x: node.x - NODE_SIZE.width / 2, y: node.y - NODE_SIZE.height / 2 },
      ];
    }),
  );
}

/** Flows created through the API have no positions, which would draw every stage on one spot. */
export function withVisiblePositions(graph: FlowGraph): FlowGraph {
  const spots = new Set(graph.stages.map((it) => `${it.positionX}:${it.positionY}`));
  return graph.stages.length > 1 && spots.size === 1
    ? moveStages(graph, tidyPositions(graph))
    : graph;
}
