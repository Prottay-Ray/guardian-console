import type { EnforcementMode } from '@/api/types';

export const MODE_LABELS: Record<EnforcementMode, string> = {
  CONTEXT_ONLY: 'No checks',
  MONITOR: 'Monitor',
  ENFORCE: 'Enforce',
};

export const MODE_EFFECTS: Record<EnforcementMode, string> = {
  CONTEXT_ONLY: 'Guardian only passes context between stages, and checks nothing.',
  MONITOR:
    'Guardian lets every request through. The log and the metrics of the service say what it would block.',
  ENFORCE: 'Guardian blocks requests that break the flow.',
};
