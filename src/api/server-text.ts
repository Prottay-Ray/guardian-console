import type { ResolutionPolicy, StoragePolicy } from './types';

const VALUES: Record<ResolutionPolicy | StoragePolicy, string> = {
  CLIENT: 'client-side storage',
  SERVER: 'server-side storage',
  INITIALIZE: '“Starts a new run”',
  COOKIE_ONLY: '“Sent by the client”',
  IDENTIFIER_ONLY: '“Found by lookup”',
  COOKIE_OR_IDENTIFIER: '“Sent by the client, otherwise found by lookup”',
};

// A text in quotes is a name that somebody chose, or a part of an expression.
const QUOTED_OR_VALUE = new RegExp(
  `"[^"]*"|\\b(${Object.keys(VALUES).join('|')})\\b(?: storage)?`,
  'g',
);

/**
 * A message of the server in the words of the console. The server also writes for coding agents, which
 * need the values of the API.
 */
export function serverText(message: string): string {
  return message.replace(QUOTED_OR_VALUE, (found: string, value?: keyof typeof VALUES) =>
    value ? VALUES[value] : found,
  );
}
