import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { expectNoRawValues, watchForRawValues } from './raw-values';
import { expectNoSilentWords, watchForSilentWords } from './silent-words';

// The first screen of a file takes long on a busy computer, and longer while the coverage is measured. Only a test that
// fails takes longer because of this.
configure({ asyncUtilTimeout: 3000 });

// Every screen that a test opens is a chance to notice one, also in dialogs and while something loads.
watchForRawValues();
watchForSilentWords();
afterEach(() => {
  cleanup();
  expectNoRawValues();
  expectNoSilentWords();
});

// jsdom has no scrolling, which the router restores after a navigation and the inspector uses.
window.scrollTo = () => undefined;
Element.prototype.scrollTo = () => undefined;

// Radix needs these for lists that open over the page. jsdom has no layout, so they do nothing.
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.hasPointerCapture = () => false;
window.ResizeObserver = class {
  observe = () => undefined;
  unobserve = () => undefined;
  disconnect = () => undefined;
};

// Without a layout, everything counts as on the screen.
window.IntersectionObserver = class {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds = [];
  constructor(private readonly notify: IntersectionObserverCallback) {}
  observe = (target: Element) =>
    queueMicrotask(() =>
      this.notify([{ isIntersecting: true, target } as IntersectionObserverEntry], this),
    );
  unobserve = () => undefined;
  disconnect = () => undefined;
  takeRecords = () => [];
};

// Nor does it know the size of a window, so tests see what a phone shows.
window.matchMedia = (media) =>
  Object.assign(new EventTarget(), {
    media,
    matches: false,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
  });
