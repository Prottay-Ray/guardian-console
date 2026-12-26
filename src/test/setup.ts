import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { expectNoRawValues, watchForRawValues } from './raw-values';

// Every screen that a test opens is a chance to notice one, also in dialogs and while something loads.
watchForRawValues();
afterEach(() => {
  cleanup();
  expectNoRawValues();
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

// Nor does it know the size of a window, so tests see what a phone shows.
window.matchMedia = (media) =>
  Object.assign(new EventTarget(), {
    media,
    matches: false,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
  });
