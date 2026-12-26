import { expect } from 'vitest';
import schema from '@/api/schema.gen.ts?raw';

/*
 * The values of the API, such as COOKIE_ONLY, are for programs. The console has its own words for them.
 */

const KNOWN = [...new Set([...schema.matchAll(/"([A-Z][A-Z0-9_]+)"/g)].map(([, value]) => value))];
const RAW_VALUE = new RegExp(`\\b(?:${KNOWN.join('|')}|[A-Z]+[0-9]*(?:_[A-Z0-9]+)+)\\b`, 'g');

/** Names that people need as they are, to set something up. */
const SETTING_PREFIX = 'GUARDIAN_';

/** The attributes that people see, or that a screen reader says. */
const TEXT_ATTRIBUTES = [
  'aria-label',
  'aria-description',
  'aria-roledescription',
  'aria-valuetext',
  'title',
  'alt',
  'placeholder',
  'value',
];

const found = new Set<string>();

/** Texts with a value of the API in them. */
export function rawValuesIn(text: string): string[] {
  return (text.match(RAW_VALUE) ?? []).filter((it) => !it.startsWith(SETTING_PREFIX));
}

function look(text: string | null) {
  if (text && rawValuesIn(text).length > 0) {
    found.add(text);
  }
}

function lookAtAttribute(element: Element, name: string) {
  // Only a field for text shows its value. That of a choice is for the program.
  if (name !== 'value' || element.matches('input:not([type=radio], [type=checkbox])')) {
    look(element.getAttribute(name));
  }
}

function lookAt(node: Node) {
  if (node instanceof Element) {
    TEXT_ATTRIBUTES.forEach((name) => lookAtAttribute(node, name));
    node.childNodes.forEach(lookAt);
  } else {
    look(node.nodeValue);
  }
}

const observer = new MutationObserver(lookAtChanges);

function lookAtChanges(changes: MutationRecord[]) {
  changes.forEach(({ target, addedNodes, attributeName }) => {
    if (attributeName !== null) {
      lookAtAttribute(target as Element, attributeName);
    } else if (addedNodes.length > 0) {
      addedNodes.forEach(lookAt);
    } else {
      look(target.nodeValue);
    }
  });
}

/** Looks at everything that appears from now on, also when it does not stay. */
export function watchForRawValues(): void {
  observer.observe(document, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: TEXT_ATTRIBUTES,
  });
}

export function expectNoRawValues(): void {
  lookAtChanges(observer.takeRecords());
  const texts = [...found];
  found.clear();
  expect(texts, 'values of the API on the screen').toEqual([]);
}
