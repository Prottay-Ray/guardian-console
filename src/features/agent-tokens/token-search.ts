import { parseId } from '@/lib/ids';

/** What the address of the page keeps. */
export interface AgentTokenSearch {
  /** The tokens of everybody, for administrators. Otherwise they are those of the user. */
  view?: 'all' | undefined;
  /** Whose tokens, among those of everybody. */
  person?: number | undefined;
  /** The token that a link leads to. */
  token?: number | undefined;
}

/** Names what it ignores as `undefined`, because the router keeps values that are left out. */
export function parseAgentTokenSearch(search: Record<string, unknown>): AgentTokenSearch {
  return {
    view: search.view === 'all' ? 'all' : undefined,
    person: parseId(search.person),
    token: parseId(search.token),
  };
}
