import { useLayoutEffect, useRef, type RefObject } from 'react';

const prefersLess = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moves an element for a moment. It then looks as its styles say, whatever happens in between. */
export function play(element: HTMLElement | null, keyframes: Keyframe[], duration: number): void {
  // Tests run without a layout, where nothing can move.
  if (element && 'animate' in element && !prefersLess()) {
    element.animate(keyframes, { duration, easing: 'ease-out' });
  }
}

/** Changes the whole page at once, fading from the old look to the new one where that works. */
export function fadePage(change: () => void): void {
  if ('startViewTransition' in document && !prefersLess()) {
    document.startViewTransition(change);
  } else {
    change();
  }
}

/**
 * For the mark of a chosen item, such as the line below a tab. Render the mark inside the item.
 * When another item is chosen, it slides there from the item before.
 */
export function useSlidingMark(chosen: string | null): RefObject<HTMLSpanElement | null> {
  const mark = useRef<HTMLSpanElement>(null);
  const previous = useRef<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const item = mark.current?.parentElement;
    const from = previous.current;
    const to = item ? { left: item.offsetLeft, width: item.offsetWidth } : null;
    previous.current = to;
    if (from && to) {
      play(
        mark.current,
        [
          { left: `${from.left - to.left}px`, width: `${from.width}px` },
          { left: '0px', width: `${to.width}px` },
        ],
        180,
      );
    }
  }, [chosen]);
  return mark;
}
