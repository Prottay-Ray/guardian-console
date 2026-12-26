import { request } from '../client';
import type {
  AgentConnection,
  AgentConnectionAnswer,
  AgentOptions,
  AgentToken,
  IssuedAgentToken,
  NewAgentToken,
  Page,
} from '../types';
import type { PageRequest } from './paging';

/** Programs that want to sign in as the agent of a person. The person decides within ten minutes. */
export const agentConnectionsApi = {
  get: (requestId: string) =>
    request<AgentConnection>('GET', '/api/v1/agent-connections/{requestId}', {
      path: { requestId },
    }),
  /** The answer has a code for the program, so it must not be kept or shown. */
  approve: (requestId: string, token: NewAgentToken) =>
    request<AgentConnectionAnswer>('POST', '/api/v1/agent-connections/{requestId}/approve', {
      path: { requestId },
      json: token,
    }),
  deny: (requestId: string) =>
    request<AgentConnectionAnswer>('POST', '/api/v1/agent-connections/{requestId}/deny', {
      path: { requestId },
    }),
};

export const agentTokensApi = {
  /** Whether coding agents can connect at all, and to which address. */
  options: () => request<AgentOptions>('GET', '/api/v1/agent-tokens/options'),
  /** Those of the caller, newest first. */
  listOwn: (page: PageRequest) =>
    request<Page<AgentToken>>('GET', '/api/v1/agent-tokens', { query: { ...page } }),
  /** Those of everybody or of one person, newest first. Only for administrators. */
  listAll: (page: PageRequest & { userId?: number | undefined }) =>
    request<Page<AgentToken>>('GET', '/api/v1/agent-tokens/all', { query: { ...page } }),
  /** The answer has the secret, which nobody can read again. */
  create: (token: NewAgentToken) =>
    request<IssuedAgentToken>('POST', '/api/v1/agent-tokens', { json: token }),
  /** Takes effect at once. Doing it twice changes nothing. */
  revoke: (tokenId: number) =>
    request<AgentToken>('POST', '/api/v1/agent-tokens/{tokenId}/revoke', { path: { tokenId } }),
};
