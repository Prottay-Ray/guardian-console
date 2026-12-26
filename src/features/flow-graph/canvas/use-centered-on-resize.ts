import { useReactFlow } from '@xyflow/react';
import { useEffect, type RefObject } from 'react';

/**
 * Keeps the middle of the canvas in the middle when the window becomes wider or narrower, such as when
 * a phone turns. Settings that open beside the canvas change its width too, but must not move the view.
 */
export function useCenteredOnResize(container: RefObject<HTMLElement | null>): void {
  const { getViewport, setViewport } = useReactFlow();
  useEffect(() => {
    const area = container.current;
    if (!area) {
      return;
    }
    let windowWidth = window.innerWidth;
    let width = area.clientWidth;
    const observer = new ResizeObserver(() => {
      const change = area.clientWidth - width;
      width = area.clientWidth;
      if (window.innerWidth !== windowWidth && change !== 0) {
        const { x, y, zoom } = getViewport();
        void setViewport({ x: x + change / 2, y, zoom });
      }
      windowWidth = window.innerWidth;
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [container, getViewport, setViewport]);
}
