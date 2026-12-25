import type { EntityStatus, FlowStatus } from '@/api/types';
import { textFor } from '@/lib/known';
import { Badge } from './ui/badge';

const LABELS: Record<EntityStatus | FlowStatus, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  ARCHIVED: 'Archived',
};

export function StatusBadge({ status }: { status: EntityStatus | FlowStatus }) {
  return (
    <Badge tone={status === 'ACTIVE' ? 'success' : 'neutral'}>{textFor(LABELS, status)}</Badge>
  );
}
