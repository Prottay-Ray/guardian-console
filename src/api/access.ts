import type { AccessLevel } from './types';

const RANK: Record<AccessLevel, number> = { VIEWER: 0, EDITOR: 1, MANAGER: 2 };

export const ACCESS_LABELS: Record<AccessLevel, string> = {
  VIEWER: 'Viewer',
  EDITOR: 'Editor',
  MANAGER: 'Manager',
};

/** Whether the caller has at least this level in a project or a flow. */
export function hasAccess(to: { accessLevel: AccessLevel }, needed: AccessLevel): boolean {
  return RANK[to.accessLevel] >= RANK[needed];
}
