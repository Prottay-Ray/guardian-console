import type { AgentToken } from '@/api/types';

const CREATED = '2026-01-01T00:00:00Z';

/** A token of Eli that works for another month and was never used. */
export function agentToken(changes: Partial<AgentToken> = {}): AgentToken {
  return {
    id: 6,
    name: 'Claude on my laptop',
    userId: 1,
    userName: 'Eli Editor',
    status: 'ACTIVE',
    readOnly: false,
    readsAuditLog: false,
    browserSignIn: false,
    clientName: null,
    allFlows: false,
    projects: [{ id: 1, name: 'Main' }],
    flows: [],
    createdAt: CREATED,
    expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    lastUsedAt: null,
    lastUsedAddress: null,
    revokedAt: null,
    revokedBy: null,
    revokedByName: null,
    ...changes,
  };
}
