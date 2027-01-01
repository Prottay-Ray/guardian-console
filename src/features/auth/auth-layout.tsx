import type { ReactNode } from 'react';
import { Logo } from '@/components/ui/logo';
import { cn } from '@/lib/cn';

interface AuthLayoutProps {
  title: string;
  /** For a page with more than a few fields. */
  wide?: boolean;
  children: ReactNode;
}

/** A page of its own, without the navigation. */
export function AuthLayout({ title, wide = false, children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-full items-center justify-center p-4">
      <title>{`${title} · Guardian`}</title>
      <div
        className={cn(
          'w-full animate-appear rounded-xl border border-line bg-surface p-6 shadow-floating sm:p-8',
          wide ? 'max-w-3xl' : 'max-w-sm',
        )}
      >
        <Logo className="mb-6" />
        <h1 className="mb-4 text-xl">{title}</h1>
        {children}
      </div>
    </main>
  );
}
