import type { Tone } from '@/components/ui/badge';
import type { ChangeMark, TryMark } from './types';

export const STAGE_MARKS: Record<
  ChangeMark | TryMark,
  { label: string; tone: Tone; className: string }
> = {
  added: { label: 'Added', tone: 'success', className: 'border-success' },
  removed: { label: 'Removed', tone: 'danger', className: 'border-danger border-dashed' },
  changed: { label: 'Changed', tone: 'warning', className: 'border-warning' },
  done: { label: 'Done', tone: 'success', className: 'border-success' },
  blocked: { label: 'Blocked', tone: 'danger', className: 'border-danger' },
  notCounted: { label: 'Not counted', tone: 'warning', className: 'border-warning' },
};
