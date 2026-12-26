import type { MouseEvent } from 'react';

/**
 * A `ref` for what takes the place of something that had the focus, so that the keyboard goes on from
 * there and a screen reader reads it.
 */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}

/**
 * Goes on from the content when what had the focus is gone, such as the link that led to this page.
 * Otherwise the next Tab would start again at the top.
 */
export function focusContent(): void {
  const main = document.querySelector('main');
  if (main && document.activeElement === document.body) {
    main.tabIndex = -1;
    main.focus({ preventScroll: true });
  }
}

/**
 * Gives the focus to a button that was clicked, as most browsers do. Safari leaves it where it was, so
 * the keyboard would not go on from the button, and a dialog could not give the focus back to it.
 */
export function focusClicked({ currentTarget }: MouseEvent<HTMLElement>): void {
  if (!currentTarget.contains(document.activeElement)) {
    currentTarget.focus({ preventScroll: true });
  }
}
