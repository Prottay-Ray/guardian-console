import { expect } from 'vitest';

/*
 * People click on the words beside a switch or a checkbox. Only a `<label>` passes that on, and
 * `aria-labelledby` looks the same on the screen without doing it.
 */

const CHOICES =
  '[role=switch], [role=checkbox], [role=radio], input[type=checkbox], input[type=radio]';

const found = new Set<string>();

/** The choices whose words do nothing. In a table, `aria-label` has words that nobody sees. */
export function silentWordsIn(root: ParentNode): string[] {
  return (
    [...root.querySelectorAll<HTMLInputElement | HTMLButtonElement>(CHOICES)]
      .filter((it) => it.matches('button, input') && it.getAttribute('aria-hidden') !== 'true')
      // The words can also be inside of the button itself.
      .filter((it) => !it.textContent.trim())
      .filter((it) => it.labels?.length === 0 && !it.hasAttribute('aria-label'))
      .map((it) => {
        const id = it.getAttribute('aria-labelledby') ?? '';
        return document.getElementById(id)?.textContent ?? 'without any words';
      })
  );
}

const look = () => silentWordsIn(document).forEach((it) => found.add(it));

/** Looks at everything that appears from now on. */
export function watchForSilentWords(): void {
  new MutationObserver(look).observe(document, { subtree: true, childList: true });
}

export function expectNoSilentWords(): void {
  const texts = [...found];
  found.clear();
  expect(texts, 'words beside a choice that do nothing').toEqual([]);
}
