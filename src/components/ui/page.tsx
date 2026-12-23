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
        'mx-auto flex w-full flex-col gap-5 px-4 py-6 sm:px-8',
        wide ? 'max-w-[110rem]' : 'max-w-6xl',
      )}
    >
      {name && <title>{`${name} · Guardian`}</title>}
      <header className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          {back && <div className="mb-1 text-xs">{back}</div>}
          <h1 className="text-xl font-medium break-words">{title}</h1>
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
    <section className={cn('overflow-hidden rounded-lg border border-line bg-surface', className)}>
      {children}
    </section>
  );
}
