import { CircleHelp, CircleOff, Eye, ShieldCheck, type LucideIcon } from 'lucide-react';
import type { EnforcementMode } from '@/api/types';
import { known, textFor } from '@/lib/known';
import { MODE_LABELS } from './modes';

const LOOKS: Record<EnforcementMode, { Icon: LucideIcon }> = {
  CONTEXT_ONLY: { Icon: CircleOff },
  MONITOR: { Icon: Eye },
  ENFORCE: { Icon: ShieldCheck },
};
const UNKNOWN_LOOK = { Icon: CircleHelp };

export function ModeLabel({ mode }: { mode: EnforcementMode }) {
  const { Icon } = known(LOOKS, mode) ?? UNKNOWN_LOOK;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {/* Puts the label on the line of the text around it, instead of the lower edge of the icon. */}
      <span className="self-baseline">{textFor(MODE_LABELS, mode)}</span>
    </span>
  );
}
