import type { KeyboardEvent } from 'react';

// A box to tick is no field to fill in. It confirms what stands above it, which has to be read first.
const FIRST_FIELD = ['input:not([readonly], [type=checkbox])', '[role=combobox]', 'textarea']
  .map((selector) => `${selector}:not(:disabled)`)
  .join();

/**
 * Focuses the dialog itself, for an `onOpenAutoFocus`. A screen reader then reads its title and text, and
 * Tab leads to its first control. No control looks as if it were the one to press.
 */
export function focusStart(event: Event): void {
  event.preventDefault();
  (event.currentTarget as HTMLElement).focus();
}

/**
 * Focuses the first field of a dialog, because someone who opened a form wants to fill it in. A form
 * that is still loading gets the focus once it is there, unless the person went somewhere else.
 */
export function focusField(event: Event): void {
  const content = event.currentTarget as HTMLElement;
  const field = content.querySelector<HTMLElement>(FIRST_FIELD);
  if (field) {
    event.preventDefault();
    field.focus();
    return;
  }
  focusStart(event);
  // It ends with the element, so nothing has to stop it when the dialog closes early.
  new MutationObserver((_, observer) => {
    const late = content.querySelector<HTMLElement>(FIRST_FIELD);
    if (late) {
      observer.disconnect();
      if (isFocusUnused(content)) {
        late.focus();
      }
    }
  }).observe(content, { childList: true, subtree: true, attributeFilter: ['disabled'] });
}

/**
 * Leads from the dialog itself back to its last control, for an `onKeyDown`. Radix only goes round from one
 * control to another, so Shift and Tab would do nothing here.
 */
export function goBackFromStart(event: KeyboardEvent<HTMLElement>): void {
  const content = event.currentTarget;
  if (event.key !== 'Tab' || !event.shiftKey || event.target !== content) {
    return;
  }
  event.preventDefault();
  const controls = content.querySelectorAll<HTMLElement>('a, button, input, textarea, [tabindex]');
  // What is hidden or disabled does not take the focus, so then it is the turn of the one before.
  for (const control of Array.from(controls).reverse()) {
    if (control.tabIndex >= 0) {
      control.focus();
    }
    if (document.activeElement === control) {
      return;
    }
  }
}

function isFocusUnused(content: HTMLElement): boolean {
  const focused = document.activeElement;
  return focused === null || focused === document.body || focused === content;
}
