import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface PageProps {
  title: ReactNode;
  /** Set when the title is not plain text. */
  documentTitle?: string;
  back?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Uses the full width, for pages with a canvas. */
  wide?: boolean;
  children: ReactNode;
}

export function Page({
  title,
  documentTitle,
  back,
  description,
  actions,
  wide = false,
  children,
}: PageProps) {
  const name = documentTitle ?? (typeof title === 'string' ? title : null);
  return (
    <div
      className={cn(
        'mx-auto flex w-full animate-appear flex-col gap-5 px-4 py-6 sm:px-8',
        wide ? 'max-w-[110rem]' : 'max-w-6xl',
      )}
    >
      {name && <title>{`${name} · Guardian`}</title>}
      <header className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          {back && (
            <div className="mb-1 -ml-1 flex items-center gap-0.5 text-xs text-muted">
              <ChevronLeft className="size-4 shrink-0" aria-hidden />
              {back}
            </div>
          )}
          <h1 className="text-xl tracking-tight break-words">{title}</h1>
          {description && <div className="mt-1 break-words text-muted">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        'overflow-hidden rounded-lg border border-line bg-surface shadow-raised',
        className,
      )}
    >
      {children}
    </section>
  );
}

interface SettingsSectionProps {
  title: string;
  hint?: ReactNode;
  children: ReactNode;
}

/** Settings that belong together, with what they are about beside them. */
export function SettingsSection({ title, hint, children }: SettingsSectionProps) {
  return (
    <Panel className="grid gap-x-12 gap-y-4 p-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-base">{title}</h2>
        {hint && <p className="mt-1 text-muted">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </Panel>
  );
}
