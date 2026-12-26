import { expect, it } from 'vitest';
import { serverText } from './server-text';

it('says the values of the API in the words of the console', () => {
  expect(serverText('With CLIENT storage, the TTL is at most 24 hours.')).toBe(
    'With client-side storage, the TTL is at most 24 hours.',
  );
  expect(serverText('Use COOKIE_OR_IDENTIFIER here')).toBe(
    'Use “Sent by the client, otherwise found by lookup” here',
  );
});

it('leaves names and expressions as they are', () => {
  const text = 'The service "CLIENT" has no key. See request.headers["SERVER"]';
  expect(serverText(text)).toBe(text);
});
