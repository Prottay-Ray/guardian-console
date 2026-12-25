/**
 * A `ref` for what takes the place of something that had the focus, so that the keyboard goes on from
 * there and a screen reader reads it.
 */
export function focusOnMount(element: HTMLElement | null): void {
  element?.focus();
}
