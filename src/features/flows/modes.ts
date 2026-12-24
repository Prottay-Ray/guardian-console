import type { EnforcementMode } from '@/api/types';

export const MODE_LABELS: Record<EnforcementMode, string> = {
  DISABLED: 'No checks',
  MONITOR: 'Monitor',
  ENFORCE: 'Enforce',
};

export const MODE_EFFECTS: Record<EnforcementMode, string> = {
  DISABLED: 'Guardian only passes context between stages, and checks nothing.',
  MONITOR: 'Guardian checks requests and reports problems, but lets every request through.',
  ENFORCE: 'Guardian blocks requests that break the flow.',
};
