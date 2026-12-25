const FIRST_FIELD = ['input:not([readonly])', '[role=combobox]', 'textarea']
  .map((selector) => `${selector}:not(:disabled)`)
  .join();

/** The button that closes the dialog. It has the focus as long as there is nothing better. */
export const CLOSE_BUTTON = { 'data-close-dialog': '' };

/**
 * Focuses the first field of a dialog, because someone who opened a form wants to fill it in. A form
 * that is still loading gets the focus once it is there, unless the person went somewhere else.
 */
export function focusFirstField(event: Event): void {
  const content = event.currentTarget as HTMLElement;
  const field = content.querySelector<HTMLElement>(FIRST_FIELD);
  if (field) {
    event.preventDefault();
    field.focus();
    return;
  }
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

function isFocusUnused(content: HTMLElement): boolean {
  const focused = document.activeElement;
  return (
    focused === null ||
    focused === document.body ||
    focused === content ||
    focused.matches('[data-close-dialog]')
  );
}
