/** Why a program cannot even ask. Another value of the address counts as a mistake of the program. */
export const REFUSALS = {
  CLIENT_UNKNOWN: {
    title: 'Guardian does not know this program',
    text: 'It may have been a long time since it was connected. Remove Guardian from the program, add it again, and let it sign in once more.',
  },
  CLIENT_NOT_ALLOWED: {
    title: 'This program is not allowed here',
    text: 'A website describes this program, and this Guardian does not accept that website. An administrator can add it to GUARDIAN_MCP_CLIENT_HOSTS. You can also connect the program with a token.',
  },
  CLIENT_UNREADABLE: {
    title: 'Guardian could not check this program',
    text: 'The website that describes the program did not give a useful answer. Try again later, or connect the program with a token.',
  },
  REDIRECT_NOT_ALLOWED: {
    title: 'Guardian cannot send you back to this program',
    text: 'The program uses an address that is not safe for this. Connect it with a token instead.',
  },
  REQUEST_INVALID: {
    title: 'This program asked in a wrong way',
    text: 'There is a mistake in the program, or the link was not complete. Start again in the program. If it happens again, connect it with a token.',
  },
} as const;

type Refusal = keyof typeof REFUSALS;

/**
 * Only the names of errors that are known here, so that a link cannot put words of its own on the page.
 * It names both, because the router keeps the value of the address for every name that is missing.
 */
export function parseConnectionSearch(search: Record<string, unknown>): {
  request?: string | undefined;
  error?: Refusal | undefined;
} {
  const { request, error } = search;
  // The router makes a number of a text that looks like one.
  const id = typeof request === 'number' ? String(request) : request;
  if (error === undefined && typeof id === 'string' && id !== '') {
    return { request: id, error: undefined };
  }
  return {
    request: undefined,
    error:
      typeof error === 'string' && Object.hasOwn(REFUSALS, error)
        ? (error as Refusal)
        : 'REQUEST_INVALID',
  };
}
