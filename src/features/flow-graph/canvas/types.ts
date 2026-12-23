import type { Connector } from '@/api/types';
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

export interface IssueCounts {
  errors: number;
  warnings: number;
}

/** What the canvas may change. Without it the canvas is read-only. */
export interface CanvasEditing {
  onMove: (positions: Positions, isDrag: boolean) => void;
  onConnect: (fromStageKey: string, toStageKey: string) => void;
  onAddAfter: (stageKey: string) => void;
  onInsert: (connector: Connector) => void;
  onDropService: (serviceId: number, position: { x: number; y: number }) => void;
}

export const SERVICE_DRAG_TYPE = 'application/x-guardian-service';
