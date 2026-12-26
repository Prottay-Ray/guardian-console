import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Around a row, so that `UnfinishedText` knows whether somebody is working in it. */
export const ROW_STYLES = 'group/row rounded-md bg-hover p-2';

/** What a row still needs. While somebody works in the row this is a hint, and afterwards a problem. */
export function UnfinishedText({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <p
      className={cn('text-xs break-words text-danger group-focus-within/row:text-muted', className)}
    >
      {children}
    </p>
  );
}
