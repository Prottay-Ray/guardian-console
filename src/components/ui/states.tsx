import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError, messageOf } from '@/api/errors';
import { cn } from '@/lib/cn';
import { Button } from './button';

interface EmptyStateProps {
  title: string;
  icon?: LucideIcon;
  children?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, icon: Icon, children, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-1 px-6 py-14 text-center">
      {Icon && (
        <span className="mb-3 flex size-10 items-center justify-center rounded-full bg-hover text-muted">
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <h2 className="text-base">{title}</h2>
      {children && <p className="max-w-sm text-muted">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const requestId = error instanceof ApiError ? error.requestId : null;
  return (
    <div role="alert">
      <EmptyState
        title="This could not be loaded"
        action={onRetry && <Button onClick={onRetry}>Try again</Button>}
      >
        {messageOf(error)}
        {requestId && <span className="mt-1 block font-mono text-xs">Request ID {requestId}</span>}
      </EmptyState>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded bg-hover', className)} aria-hidden />;
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3 p-4" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-6" />
      ))}
    </div>
  );
}
