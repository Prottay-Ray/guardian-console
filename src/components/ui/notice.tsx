import { CircleAlert, CircleCheck, Hourglass, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const STYLES = {
  info: { box: 'bg-accent-soft text-ink', icon: 'text-accent', Icon: Info },
  /** Something goes on by itself, and nobody has to do anything. */
  waiting: { box: 'bg-accent-soft text-ink', icon: 'text-accent', Icon: Hourglass },
  success: { box: 'bg-success-soft text-ink', icon: 'text-success', Icon: CircleCheck },
  warning: { box: 'bg-warning-soft text-ink', icon: 'text-warning', Icon: TriangleAlert },
  danger: { box: 'bg-danger-soft text-ink', icon: 'text-danger', Icon: CircleAlert },
} as const;

interface NoticeProps {
  tone?: keyof typeof STYLES;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Notice({ tone = 'info', children, action, className }: NoticeProps) {
  const { box, icon, Icon } = STYLES[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : undefined}
      className={cn('flex items-start gap-2 rounded-md px-3 py-2', box, className)}
    >
      <Icon className={cn('mt-0.5 size-4 shrink-0', icon)} aria-hidden />
      <div className="min-w-0 flex-1 break-words">
        {children}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}
