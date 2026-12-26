import { useCallback, useState } from 'react';

/**
 * Whether an element has been on the screen, or almost. What costs a request of its own for each row
 * of a long list waits for that.
 */
export function useWasSeen(): [(element: Element | null) => (() => void) | undefined, boolean] {
  const [wasSeen, setSeen] = useState(false);
  const watch = useCallback((element: Element | null) => {
    if (!element) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((it) => it.isIntersecting)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [watch, wasSeen];
}
