import type { Connector, FlowGraph, Stage } from '@/api/types';
import {
  DEFAULT_VALIDATOR,
  defaultStorage,
  freeStageName,
  hasDefaultStorage,
  hasStorageSettings,
  LIMITS,
  validatorOf,
  withoutStorage,
  withValidator,
} from './stage';

/* Every edit returns a new graph and leaves the old one untouched, which makes undo trivial. */

export const NODE_SIZE = { width: 248, height: 104 } as const;
export const ROW_GAP = 76;
export const COLUMN_GAP = 48;

interface NewStage {
  serviceId: number | null;
  name: string;
  position: { x: number; y: number };
}

export function createStage({ serviceId, name, position }: NewStage): Stage {
  return {
    stageKey: crypto.randomUUID(),
    serviceId,
    name,
    type: 'API',
    storagePolicy: null,
    ttlMs: null,
    contextWhitelist: null,
    positionX: Math.round(position.x),
    positionY: Math.round(position.y),
    identifier: null,
    validator: null,
  };
}

export function addStage(graph: FlowGraph, stage: Stage): FlowGraph {
  return { ...graph, stages: [...graph.stages, stage] };
}

export function addStageAfter(graph: FlowGraph, sourceKey: string, stage: Stage): FlowGraph {
  return connect(addStage(graph, stage), sourceKey, stage.stageKey);
}

/** Puts a stage between two connected stages and moves what follows down to make room. */
export function insertStage(graph: FlowGraph, connector: Connector, stage: Stage): FlowGraph {
  const target = graph.stages.find((it) => it.stageKey === connector.toStageKey);
  const source = graph.stages.find((it) => it.stageKey === connector.fromStageKey);
  if (!target || !source) {
    return graph;
  }
  const row = NODE_SIZE.height + ROW_GAP;
  const missing = source.positionY + 2 * row - target.positionY;
  const isBelow = target.positionY > source.positionY;
  const stages =
    isBelow && missing > 0
      ? graph.stages.map((it) =>
          it.positionY >= target.positionY ? { ...it, positionY: it.positionY + missing } : it,
        )
      : graph.stages;
  const { x, y } = freeSpot(stages, target.positionX, source.positionY + row);
  const placed = { ...stage, positionX: x, positionY: y };
  const without = disconnect({ ...graph, stages }, connector);
  const added = addStageAfter(without, connector.fromStageKey, placed);
  return connect(added, stage.stageKey, connector.toStageKey);
}

export function connect(graph: FlowGraph, from: string, to: string): FlowGraph {
  if (graph.connectors.some((it) => it.fromStageKey === from && it.toStageKey === to)) {
    return graph;
  }
  if (from === to) {
    return setRepetition(graph, from, { min: 1, max: null });
  }
  // From now on the stage passes something on, so it needs a place and a time for that.
  const ready = updateStage(graph, from, (stage) =>
    hasStorageSettings(stage) ? stage : { ...stage, ...defaultStorage(stage) },
  );
  return { ...ready, connectors: [...graph.connectors, { fromStageKey: from, toStageKey: to }] };
}

/** An end stage must not have these settings. Those that somebody chose stay until they decide. */
function clearUnusedDefaults(graph: FlowGraph): FlowGraph {
  const leading = new Set(
    graph.connectors.filter((it) => it.fromStageKey !== it.toStageKey).map((it) => it.fromStageKey),
  );
  return {
    ...graph,
    stages: graph.stages.map((stage) =>
      hasDefaultStorage(stage) && !leading.has(stage.stageKey)
        ? withoutStorage(graph, stage)
        : stage,
    ),
  };
}

export function disconnect(graph: FlowGraph, connector: Connector): FlowGraph {
  if (connector.fromStageKey === connector.toStageKey) {
    return setRepetition(graph, connector.fromStageKey, null);
  }
  return clearUnusedDefaults({
    ...graph,
    connectors: graph.connectors.filter(
      (it) => it.fromStageKey !== connector.fromStageKey || it.toStageKey !== connector.toStageKey,
    ),
  });
}

export interface Repetition {
  min: number;
  max: number | null;
}

/**
 * Repeating needs a connector from the stage to itself and a limit above one. The server refuses
 * either without the other, so both always change together.
 */
export function setRepetition(
  graph: FlowGraph,
  stageKey: string,
  repetition: Repetition | null,
): FlowGraph {
  const others = graph.connectors.filter(
    (it) => it.fromStageKey !== stageKey || it.toStageKey !== stageKey,
  );
  const loop = { fromStageKey: stageKey, toStageKey: stageKey };
  const hadLoop = others.length < graph.connectors.length;
  const limits = {
    repeatMin: repetition ? repetition.min : DEFAULT_VALIDATOR.repeatMin,
    repeatMax: repetition ? repetition.max : DEFAULT_VALIDATOR.repeatMax,
  };
  const withLimits = updateStage(graph, stageKey, (stage) => withValidator(stage, limits));
  if (repetition === null) {
    return hadLoop ? { ...withLimits, connectors: others } : withLimits;
  }
  return hadLoop ? withLimits : { ...withLimits, connectors: [...graph.connectors, loop] };
}

export function repetitionOf(stage: Stage): Repetition {
  const { repeatMin, repeatMax } = validatorOf(stage);
  return { min: repeatMin, max: repeatMax };
}

export function updateStage(
  graph: FlowGraph,
  stageKey: string,
  change: (stage: Stage) => Stage,
): FlowGraph {
  return {
    ...graph,
    stages: graph.stages.map((stage) => (stage.stageKey === stageKey ? change(stage) : stage)),
  };
}

/** Removes the stages with their connectors. Nothing is reconnected. */
export function removeStages(graph: FlowGraph, stageKeys: readonly string[]): FlowGraph {
  const removed = new Set(stageKeys);
  return clearUnusedDefaults({
    ...graph,
    stages: graph.stages.filter((stage) => !removed.has(stage.stageKey)),
    connectors: graph.connectors.filter(
      (it) => !removed.has(it.fromStageKey) && !removed.has(it.toStageKey),
    ),
  });
}

export type Positions = ReadonlyMap<string, { x: number; y: number }>;

export function moveStages(graph: FlowGraph, positions: Positions): FlowGraph {
  const stages = graph.stages.map((stage) => {
    const position = positions.get(stage.stageKey);
    const x = position ? Math.round(position.x) : stage.positionX;
    const y = position ? Math.round(position.y) : stage.positionY;
    if (x === stage.positionX && y === stage.positionY) {
      return stage;
    }
    return { ...stage, positionX: x, positionY: y };
  });
  const hasMoved = stages.some((stage, index) => stage !== graph.stages[index]);
  return hasMoved ? { ...graph, stages } : graph;
}

export interface StageClip {
  stages: Stage[];
  connectors: Connector[];
}

export function copyStages(graph: FlowGraph, stageKeys: readonly string[]): StageClip {
  const keys = new Set(stageKeys);
  return {
    stages: graph.stages.filter((stage) => keys.has(stage.stageKey)),
    connectors: graph.connectors.filter(
      (it) => keys.has(it.fromStageKey) && keys.has(it.toStageKey),
    ),
  };
}

const PASTE_OFFSET = 40;
const COPY_SUFFIX = ' copy';

/** Pasted stages are new stages, so they get new keys. */
export function pasteStages(
  graph: FlowGraph,
  clip: StageClip,
): { graph: FlowGraph; stageKeys: string[] } {
  const keys = new Map(clip.stages.map((stage) => [stage.stageKey, crypto.randomUUID() as string]));
  const newKey = (key: string) => keys.get(key) ?? key;
  const stages: Stage[] = [];
  for (const stage of clip.stages) {
    stages.push({
      ...stage,
      stageKey: newKey(stage.stageKey),
      name: freeStageName([...graph.stages, ...stages], copyName(stage.name ?? 'Stage')),
      positionX: stage.positionX + PASTE_OFFSET,
      positionY: stage.positionY + PASTE_OFFSET,
    });
  }
  const connectors = clip.connectors.map((it) => ({
    fromStageKey: newKey(it.fromStageKey),
    toStageKey: newKey(it.toStageKey),
  }));
  return {
    graph: {
      ...graph,
      stages: [...graph.stages, ...stages],
      connectors: [...graph.connectors, ...connectors],
    },
    stageKeys: stages.map((stage) => stage.stageKey),
  };
}

function copyName(name: string): string {
  return / copy(?: \d+)?$/.test(name)
    ? name
    : `${name.slice(0, LIMITS.nameLength - COPY_SUFFIX.length)}${COPY_SUFFIX}`;
}

/** A free spot below a stage, to the right of the stages that are already there. */
export function positionBelow(graph: FlowGraph, source: Stage): { x: number; y: number } {
  return freeSpot(graph.stages, source.positionX, source.positionY + NODE_SIZE.height + ROW_GAP);
}

function freeSpot(stages: readonly Stage[], startX: number, y: number): { x: number; y: number } {
  let x = startX;
  while (stages.some((it) => overlaps(it, x, y))) {
    x += NODE_SIZE.width + COLUMN_GAP;
  }
  return { x, y };
}

function overlaps(stage: Stage, x: number, y: number): boolean {
  return (
    Math.abs(stage.positionX - x) < NODE_SIZE.width &&
    Math.abs(stage.positionY - y) < NODE_SIZE.height
  );
}
