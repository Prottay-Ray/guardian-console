import { CircleOff, Eye, ShieldCheck, type LucideIcon } from 'lucide-react';
import type { EnforcementMode } from '@/api/types';
import { MODE_LABELS } from './modes';

const ICONS: Record<EnforcementMode, LucideIcon> = {
  DISABLED: CircleOff,
  MONITOR: Eye,
  ENFORCE: ShieldCheck,
};

export function ModeLabel({ mode }: { mode: EnforcementMode }) {
  const Icon = ICONS[mode];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {/* Puts the label on the line of the text around it, instead of the lower edge of the icon. */}
      <span className="self-baseline">{MODE_LABELS[mode]}</span>
    </span>
  );
}
