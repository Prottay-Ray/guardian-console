import type { ReactNode } from 'react';
import { Logo } from '@/components/ui/logo';

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-full items-center justify-center p-4">
      <title>{`${title} · Guardian`}</title>
      <div className="w-full max-w-sm animate-appear rounded-xl border border-line bg-surface p-6 shadow-floating sm:p-8">
        <Logo className="mb-6" />
        <h1 className="mb-4 text-xl">{title}</h1>
        {children}
      </div>
    </main>
  );
}
