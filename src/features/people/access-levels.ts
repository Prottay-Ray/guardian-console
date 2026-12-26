import { ACCESS_LABELS } from '@/api/access';
import type { AccessLevel } from '@/api/types';

export const LEVELS: readonly { value: AccessLevel; label: string; can: string }[] = [
  { value: 'VIEWER', label: ACCESS_LABELS.VIEWER, can: 'Sees flows, versions and history.' },
  {
    value: 'EDITOR',
    label: ACCESS_LABELS.EDITOR,
    can: 'Also changes flows and publishes them, except to protected environments such as Production.',
  },
  {
    value: 'MANAGER',
    label: ACCESS_LABELS.MANAGER,
    can: 'Also publishes to protected environments, archives and moves flows, and manages people.',
  },
];
