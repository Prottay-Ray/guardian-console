import { useReactFlow } from '@xyflow/react';
import { useEffect, type RefObject } from 'react';
import type { FlowGraph, Stage } from '@/api/types';
import { NODE_SIZE } from '../model/edits';

/** At this size, people can read a stage without effort. */
export const READABLE_ZOOM = 0.7;
const EDGE_SPACE = 24;

export interface FocusRequest {
  stageKey: string;
  /** Changes with every request, so asking for the same stage twice works. */
  nonce: number;
}

interface FocusedStage {
  focus: FocusRequest | null;
  graph: FlowGraph;
  reducedMotion: boolean;
}

/** Brings a stage into view when somebody asks for it. */
export function useFocusedStage(
  container: RefObject<HTMLElement | null>,
  { focus, graph, reducedMotion }: FocusedStage,
) {
  const { flowToScreenPosition, setCenter, getZoom, getViewport, setViewport } = useReactFlow();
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
