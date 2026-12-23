import type { EntityStatus } from '@/api/types';
import { Badge } from './ui/badge';

export function StatusBadge({ status }: { status: EntityStatus }) {
  return status === 'ACTIVE' ? (
    <Badge tone="success">Active</Badge>
  ) : (
    <Badge tone="neutral">Inactive</Badge>
  );
}
