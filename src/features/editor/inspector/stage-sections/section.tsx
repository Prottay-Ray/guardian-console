import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function Section({
  title,
  icon: Icon,
  hint,
  children,
}: {
  title: string;
  icon: LucideIcon;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 border-t border-line px-4 py-5">
      <div className="flex gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-hover text-muted">
          <Icon className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3>{title}</h3>
          <p className="text-xs text-muted">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
