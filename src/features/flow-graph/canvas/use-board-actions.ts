import { useReactFlow, type FinalConnectionState } from '@xyflow/react';
import type { DragEvent, MouseEvent as ReactMouseEvent } from 'react';
import { NODE_SIZE } from '../model/edits';
import { SERVICE_DRAG_TYPE, type CanvasEditing, type Point } from './types';

/** A shorter pull was a click on the handle that slipped. */
const MIN_PULL = 40;

function pointOf(event: MouseEvent | TouchEvent): Point | null {
  const point = 'changedTouches' in event ? event.changedTouches[0] : event;
  return point ? { x: point.clientX, y: point.clientY } : null;
}

/** What the pointer can add to the board: a dropped service, or a stage at an empty place. */
export function useBoardActions(editing: CanvasEditing | null) {
  const { screenToFlowPosition } = useReactFlow();
  return {
    onDragOver: (event: DragEvent) => {
      if (editing && event.dataTransfer.types.includes(SERVICE_DRAG_TYPE)) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }
    },
    onDrop: (event: DragEvent) => {
      const serviceId = Number(event.dataTransfer.getData(SERVICE_DRAG_TYPE));
      if (editing && serviceId > 0) {
        event.preventDefault();
        const point = screenToFlowPosition({ x: event.clientX, y: event.clientY });
        editing.onDropService(serviceId, point);
      }
    },
    onDoubleClick: (event: ReactMouseEvent) => {
      const isEmptyPlace = (event.target as Element).classList.contains('react-flow__pane');
      if (editing && isEmptyPlace) {
        const screen = { x: event.clientX, y: event.clientY };
        editing.onAddAt(screenToFlowPosition(screen), screen);
      }
    },
    /** A connector that was pulled to a stage connects to it, and one to an empty place adds one. */
    onConnectEnd: (event: MouseEvent | TouchEvent, connection: FinalConnectionState) => {
      const { fromNode, fromHandle, toHandle, from } = connection;
      const screen = pointOf(event);
      if (!editing || !fromNode || !screen || toHandle || fromHandle.type !== 'source') {
        return;
      }
      const under = document.elementFromPoint(screen.x, screen.y);
      const stageKey = under?.closest('.react-flow__node')?.getAttribute('data-id');
      const { x, y } = screenToFlowPosition(screen);
      if (stageKey) {
        if (stageKey !== fromNode.id) {
          editing.onConnect(fromNode.id, stageKey);
        }
      } else if (
        under?.closest('.react-flow__pane') &&
        Math.hypot(x - from.x, y - from.y) >= MIN_PULL
      ) {
        editing.onAddAfter(fromNode.id, { x: x - NODE_SIZE.width / 2, y });
      }
    },
  };
}
