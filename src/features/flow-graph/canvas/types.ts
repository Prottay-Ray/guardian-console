import type { Connector } from '@/api/types';
import type { SelectOption } from '@/components/ui/select';
import type { Positions } from '../model/edits';

export interface Selection {
  stageKeys: readonly string[];
  /** The ID from connectorId(). */
  connectorIds: readonly string[];
}

export const NO_SELECTION: Selection = { stageKeys: [], connectorIds: [] };

export function connectorId(connector: Connector): string {
  return `${connector.fromStageKey}>${connector.toStageKey}`;
}

/** How something differs from the version it is compared with. */
export type ChangeMark = 'added' | 'removed' | 'changed';

/** What happened at a stage when someone tried requests. */
export type TryMark = 'done' | 'blocked' | 'notCounted';

/** Whether a stage works where the flow runs. One that works has no mark. */
export type HealthMark = 'broken' | 'failing' | 'older' | 'absent' | 'monitored' | 'idle';

export type StageMark = ChangeMark | TryMark | HealthMark;

export interface IssueCounts {
  errors: number;
  warnings: number;
}

export interface Point {
  x: number;
  y: number;
}

/** What the canvas may change. Without it the canvas is read-only. */
export interface CanvasEditing {
  onMove: (positions: Positions, isDrag: boolean) => void;
  onConnect: (fromStageKey: string, toStageKey: string) => void;
  /** Without a position the new stage goes below the one before it. */
  onAddAfter: (stageKey: string, position?: Point) => void;
  /** Someone asked for a stage at an empty place. `screen` is that place in the window. */
  onAddAt: (position: Point, screen: Point) => void;
  onRename: (stageKey: string, name: string) => void;
  onRemove: (stageKey: string) => void;
  /** The services a stage can belong to, with the one it has now. */
  serviceOptions: (serviceId: number | null) => readonly SelectOption<number | null>[];
  onChangeService: (stageKey: string, serviceId: number | null) => void;
  /** Someone wants to know what is wrong with one stage. */
  onShowIssues: (stageKey: string) => void;
  onInsert: (connector: Connector) => void;
  onDropService: (serviceId: number, position: Point) => void;
}

export const SERVICE_DRAG_TYPE = 'application/x-guardian-service';
