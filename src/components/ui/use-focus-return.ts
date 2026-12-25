import { useRef } from 'react';

/** The button behind an item of a menu, because the menu closes when the dialog opens. */
function lastingControl(element: Element | null): Element | null {
  const button = element?.closest('[role=menu]')?.getAttribute('aria-labelledby');
  return button ? document.getElementById(button) : element;
}

/**
 * Gives the focus back to what opened a dialog. Radix only does that for its own trigger, and the
 * dialogs here have none. Call `remember` when the dialog opens, and `giveBack` when it closes.
 */
export function useFocusReturn() {
  const opener = useRef<Element | null>(null);
  return {
    remember: () => {
      opener.current = lastingControl(document.activeElement);
    },
    giveBack: (event: Event) => {
      event.preventDefault();
      // What happened in the dialog may have put the focus somewhere else already.
      if (document.activeElement !== document.body) {
        return;
      }
      if (opener.current instanceof HTMLElement && opener.current !== document.body) {
        opener.current.focus();
      }
      // The opener can be gone because of the dialog. The keyboard then goes on from the page.
      if (document.activeElement === document.body) {
        document.querySelector('main')?.focus();
      }
    },
  };
}
