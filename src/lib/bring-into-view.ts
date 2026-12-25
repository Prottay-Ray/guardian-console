/** A `ref` for what appears outside the part of the page that someone sees, such as on a phone. */
export function bringIntoView(element: HTMLElement | null): void {
  element?.scrollIntoView({ block: 'nearest' });
}
