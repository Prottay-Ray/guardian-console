import { MarkerType, Position, type NodeHandle } from '@xyflow/react';
import type { Connector, FlowGraph } from '@/api/types';
import { textFor } from '@/lib/known';
import { countingOf } from '../model/counting';
import { NODE_SIZE } from '../model/edits';
import { nameOf } from '../model/stage';
import { repetitionLabel, timeWindowLabel } from '../model/timing';
import { topologyOf, type Topology } from '../model/topology';
import {
  lineColor,
  type ConnectorEdgeData,
  type ConnectorEdgeType,
  type LabelPlace,
} from './connector-edge';
import { STORAGE_IN_TEXT } from '../run-texts';
import { describeStage, type StageNodeData, type StageNodeType } from './stage-node';
import {
  connectorId,
  type ChangeMark,
  type HealthMark,
  type IssueCounts,
  type StageMark,
  type TryMark,
} from './types';

export interface GraphView {
  graph: FlowGraph;
  serviceNames: ReadonlyMap<number, string>;
  issues?: ReadonlyMap<string, IssueCounts>;
  marks?: ReadonlyMap<string, ChangeMark>;
  /** What happened to the requests that someone tried. */
  tries?: ReadonlyMap<string, TryMark>;
  /** What the running services say about the stages. */
  health?: ReadonlyMap<string, HealthMark>;
}

// Stages have a fixed size, so the handles are known and connectors never wait for a measurement.
const HANDLES: NodeHandle[] = [
  { type: 'target', position: Position.Top, x: NODE_SIZE.width / 2, y: 0, width: 1, height: 1 },
  {
    type: 'source',
    position: Position.Bottom,
    x: NODE_SIZE.width / 2,
    y: NODE_SIZE.height,
    width: 1,
    height: 1,
  },
];

/** Keeps the old node object when nothing about it changed, so React skips drawing it again. */
export function buildNodes(view: GraphView, previous: readonly StageNodeType[]): StageNodeType[] {
  const topology = topologyOf(view.graph);
  const before = new Map(previous.map((node) => [node.id, node]));
  // A comparison draws two versions on top of each other, so nothing can be said about the runs.
  const counting = view.marks ? null : countingOf(view.graph);
  return view.graph.stages.map((stage) => {
    const counts = view.issues?.get(stage.stageKey);
    const data: StageNodeData = {
      stage,
      role: topology.roleOf(stage.stageKey),
      serviceName: serviceNameOf(view, stage.serviceId),
      countsOnce: counting?.get(stage.stageKey) === 'once',
      errors: counts?.errors ?? 0,
      warnings: counts?.warnings ?? 0,
      mark: markOf(view, stage.stageKey),
    };
    const old = before.get(stage.stageKey);
    const samePosition = old?.position.x === stage.positionX && old.position.y === stage.positionY;
    if (old && samePosition && sameData(old.data, data)) {
      return old;
    }
    return {
      ...old,
      id: stage.stageKey,
      type: 'stage',
      position: { x: stage.positionX, y: stage.positionY },
      data: old && sameData(old.data, data) ? old.data : data,
      width: NODE_SIZE.width,
      height: NODE_SIZE.height,
      handles: HANDLES,
      ariaLabel: describeStage(data),
    };
  });
}

function markOf({ marks, tries, health }: GraphView, stageKey: string): StageMark | null {
  return marks?.get(stageKey) ?? tries?.get(stageKey) ?? health?.get(stageKey) ?? null;
}

export function buildEdges(
  view: GraphView,
  previous: readonly ConnectorEdgeType[],
): ConnectorEdgeType[] {
  const stages = new Map(view.graph.stages.map((stage) => [stage.stageKey, stage]));
  const topology = topologyOf(view.graph);
  const before = new Map(previous.map((edge) => [edge.id, edge]));
  return view.graph.connectors.flatMap((connector) => {
    const source = stages.get(connector.fromStageKey);
    const target = stages.get(connector.toStageKey);
    if (!source || !target) {
      return [];
    }
    const id = connectorId(connector);
    const isLoop = source === target;
    const mark = view.marks?.get(id);
    const data: ConnectorEdgeData = {
      connector,
      between: `${nameOf(source)} and ${nameOf(target)}`,
      storage: source.storagePolicy,
      label: isLoop ? repetitionLabel(source) : timeWindowLabel(source, target),
      mark: mark === 'changed' ? null : (mark ?? null),
      labelAt: labelPlace(topology, connector),
    };
    const suffix = [data.label, data.storage && textFor(STORAGE_IN_TEXT, data.storage)]
      .filter(Boolean)
      .map((it) => `, ${it}`)
      .join('');
    const ariaLabel = isLoop
      ? `${nameOf(source)} repeats${suffix}`
      : `From ${nameOf(source)} to ${nameOf(target)}${suffix}`;
    const old = before.get(id);
    if (old?.data && old.ariaLabel === ariaLabel && sameEdgeData(old.data, data)) {
      return [old];
    }
    return [
      {
        id,
        type: 'connector' as const,
        source: source.stageKey,
        target: target.stageKey,
        data,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: lineColor(data),
        },
        ariaLabel,
      },
    ];
  });
}

function labelPlace(topology: Topology, { fromStageKey, toStageKey }: Connector): LabelPlace {
  const isOther = (key: string) => (other: string) => other !== key;
  const branches = topology.successorsOf(fromStageKey).filter(isOther(fromStageKey)).length > 1;
  const merges = topology.predecessorsOf(toStageKey).filter(isOther(toStageKey)).length > 1;
  if (branches && merges) {
    return 'middle';
  }
  return branches ? 'target' : 'source';
}

export function serviceNameOf(
  { serviceNames }: Pick<GraphView, 'serviceNames'>,
  serviceId: number | null,
): string {
  if (serviceId === null) {
    return 'No service';
  }
  return serviceNames.get(serviceId) ?? `Service ${serviceId}`;
}

function sameData(a: StageNodeData, b: StageNodeData): boolean {
  return (
    a.stage === b.stage &&
    a.role === b.role &&
    a.serviceName === b.serviceName &&
    a.countsOnce === b.countsOnce &&
    a.errors === b.errors &&
    a.warnings === b.warnings &&
    a.mark === b.mark
  );
}

function sameEdgeData(a: ConnectorEdgeData, b: ConnectorEdgeData): boolean {
  return (
    a.storage === b.storage && a.label === b.label && a.mark === b.mark && a.labelAt === b.labelAt
  );
}
