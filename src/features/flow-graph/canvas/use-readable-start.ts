import {
  getNodesBounds,
  getViewportForBounds,
  useReactFlow,
  type FitViewOptions,
} from '@xyflow/react';
import { useEffect, type RefObject } from 'react';
import type { StageNodeType } from './stage-node';
import { READABLE_ZOOM } from './use-focused-stage';

/** To see a short flow as a whole is worth a smaller text. */
const SMALLEST_WHOLE = 0.5;
const EDGE = 32;

interface ReadableStart {
  isEnabled: boolean;
  nodes: StageNodeType[];
  fit: FitViewOptions & { maxZoom: number };
}

/** Shows the whole flow, or its beginning when the whole would be too small to read. */
export function useReadableStart(
  container: RefObject<HTMLElement | null>,
  { isEnabled, nodes, fit }: ReadableStart,
) {
  const { setViewport } = useReactFlow();
  useEffect(() => {
    if (!isEnabled || !container.current) {
      return;
    }
    const { clientWidth, clientHeight } = container.current;
    const bounds = getNodesBounds(nodes);
    const viewFrom = (minZoom: number) =>
      getViewportForBounds(
        bounds,
        clientWidth,
        clientHeight,
        minZoom,
        fit.maxZoom,
        fit.padding ?? 0,
      );
    const whole = viewFrom(0);
    if (whole.zoom >= SMALLEST_WHOLE) {
      void setViewport(whole);
      return;
    }
    // In the middle where it fits, and otherwise from the first stage on.
    const { x, y, zoom } = viewFrom(READABLE_ZOOM);
    void setViewport({
      x: Math.max(x, EDGE - bounds.x * zoom),
      y: Math.max(y, EDGE - bounds.y * zoom),
      zoom,
    });
    // Only once. After that, the view belongs to the person who moves it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
