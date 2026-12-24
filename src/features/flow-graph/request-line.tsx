import { cn } from '@/lib/cn';
import { summarizeMatcher } from './expressions/matcher';

const METHOD = /^([A-Z]+) (.+)$/s;

/** The request of a stage on one line, with the method set apart from the path. */
export function RequestLine({
  matcher,
  className,
}: {
  matcher: string | null;
  className?: string;
}) {
  const text = summarizeMatcher(matcher);
  if (text === null) {
    return (
      <div className={cn('truncate text-xs text-muted italic', className)}>Request not set</div>
    );
  }
  const [, method, path] = METHOD.exec(text) ?? [];
  return (
    <div className={cn('truncate font-mono text-xs', className)} title={text}>
      {method && (
        <>
          <span className="rounded bg-hover px-1 py-0.5 font-medium text-muted">{method}</span>{' '}
        </>
      )}
      {path ?? text}
    </div>
  );
}
