import type { EnforcementMode } from '@/api/types';

export const MODE_LABELS: Record<EnforcementMode, string> = {
  DISABLED: 'Off',
  MONITOR: 'Monitor',
  ENFORCE: 'Enforce',
};

export const MODE_EFFECTS: Record<EnforcementMode, string> = {
  DISABLED: 'Requests are not checked. Context can still be passed between stages.',
  MONITOR: 'Guardian checks requests and reports problems, but lets every request through.',
  ENFORCE: 'Guardian blocks requests that break the flow.',
};
