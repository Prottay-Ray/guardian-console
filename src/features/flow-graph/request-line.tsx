import { Filter } from 'lucide-react';
import { cn } from '@/lib/cn';
import { summarizeMatcher, summarizeRequest } from './expressions/matcher';

interface RequestLineProps {
  matcher: string | null;
  className?: string;
}

/** The request of a stage on one line, with the method set apart from the path. */
export function RequestLine({ matcher, className }: RequestLineProps) {
  if (matcher === null) {
    return (
      <div className={cn('truncate text-xs text-muted italic', className)}>Request not set</div>
    );
  }
  const request = summarizeRequest(matcher);
  if (request === null) {
    return (
      <div className={cn('truncate font-mono text-xs', className)} title={matcher}>
        {matcher}
      </div>
    );
  }
  return (
    <div
      className={cn('flex items-center gap-1.5 font-mono text-xs', className)}
      title={summarizeMatcher(matcher) ?? undefined}
    >
      <span className="shrink-0 rounded bg-hover px-1 py-0.5 font-medium text-muted">
        {request.method}
      </span>{' '}
      <span className={cn('min-w-0 truncate', !request.path && 'font-sans text-muted italic')}>
        {request.path || 'path not set'}
      </span>
      {request.conditionCount !== 0 && (
        <span className="flex shrink-0 items-center gap-0.5 font-sans text-muted">
          <Filter className="size-3" aria-hidden />
          {request.conditionCount}
          <span className="sr-only">
            {' '}
            {request.conditionCount === 1 ? 'condition' : 'conditions'}
          </span>
        </span>
      )}
    </div>
  );
}
