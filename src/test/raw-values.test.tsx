import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { expectNoRawValues, rawValuesIn } from './raw-values';

it('knows the values of the API, and those that it may have later', () => {
  expect(rawValuesIn('Use SERVER or COOKIE_ONLY, not EDGE_STORE')).toEqual([
    'SERVER',
    'COOKIE_ONLY',
    'EDGE_STORE',
  ]);
  expect(rawValuesIn('Server-side, with GUARDIAN_REDIS_URL and POST')).toEqual([]);
});

it('notices them on the screen, also in a name for screen readers and when they are gone again', async () => {
  const { rerender } = render(<p>Kept CLIENT</p>);
  expect(expectNoRawValues).toThrow(/CLIENT/);
  rerender(<p aria-label="Kept SERVER">Kept</p>);
  await Promise.resolve();
  rerender(<p>Kept</p>);
  expect(expectNoRawValues).toThrow(/SERVER/);
});
