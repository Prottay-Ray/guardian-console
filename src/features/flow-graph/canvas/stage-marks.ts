import type { Tone } from '@/components/ui/badge';
import type { StageMark } from './types';

export const STAGE_MARKS: Record<StageMark, { label: string; tone: Tone; className: string }> = {
  added: { label: 'Added', tone: 'success', className: 'border-success' },
  removed: { label: 'Removed', tone: 'danger', className: 'border-danger border-dashed' },
  changed: { label: 'Changed', tone: 'warning', className: 'border-warning' },
  done: { label: 'Done', tone: 'success', className: 'border-success' },
  blocked: { label: 'Blocked', tone: 'danger', className: 'border-danger' },
  broken: { label: 'Does not work', tone: 'danger', className: 'border-danger' },
  // In the editor, where it is about the version that runs and not about the one on the screen.
  failing: { label: 'Does not work', tone: 'warning', className: 'border-warning' },
  // An older version, or an older setting.
  older: { label: 'Not up to date', tone: 'warning', className: 'border-warning' },
  absent: { label: 'Not connected', tone: 'warning', className: 'border-warning border-dashed' },
  monitored: { label: 'Only monitored', tone: 'warning', className: 'border-warning' },
  idle: { label: 'No request yet', tone: 'neutral', className: 'border-dashed' },
  notCounted: { label: 'Not counted', tone: 'warning', className: 'border-warning' },
};
