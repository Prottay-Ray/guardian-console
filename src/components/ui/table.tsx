import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface TableProps {
  label: string;
  head: ReactNode;
  children: ReactNode;
}

export function Table({ label, head, children }: TableProps) {
  return (
    // Positioned, so that text for screen readers scrolls with the table instead of widening the page.
    <div className="relative overflow-x-auto">
      <table className="w-full border-collapse text-left" aria-label={label}>
        <thead>
          <tr className="border-b border-line bg-canvas/60">{head}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={cn(
        'px-4 py-2 text-xs font-medium whitespace-nowrap text-muted sm:px-5',
        className,
      )}
      {...props}
    />
  );
}

export function Tr({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      className={cn(
        'border-b border-line transition-colors last:border-0 hover:bg-hover/50',
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('px-4 py-3 sm:px-5', className)} {...props} />;
}
