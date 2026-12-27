import { useRef, type KeyboardEvent } from 'react';

/**
 * For a list of Radix. It moves the focus to another option in a timer, and a browser that is busy
 * handles the next key first. Enter then chose the option from before. Here it waits for the focus.
 */
export function useKeysInOrder() {
  const moves = useRef(0);
  const isSearching = useRef(false);
  return (event: KeyboardEvent<HTMLElement>) => {
    const { key, currentTarget: list } = event;
    // While somebody types a name, a space is a part of it and chooses nothing.
    const chooses = key === 'Enter' || (key === ' ' && !isSearching.current);
    if (!chooses) {
      const isLetter = key.length === 1;
      if (isLetter || /^(Arrow|Home|End|Page)/.test(key)) {
        isSearching.current = isLetter;
        moves.current += 1;
        // The timer of Radix starts after this one, so only a second one is certain to be later.
        setTimeout(() => setTimeout(() => (moves.current -= 1)));
      }
      return;
    }
    if (moves.current === 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setTimeout(() => {
      const option = document.activeElement;
      if (list.contains(option)) {
        option?.dispatchEvent(
          new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        );
      }
    });
  };
}
