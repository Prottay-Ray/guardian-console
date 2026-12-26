import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface TableProps {
  label: string;
  head: ReactNode;
  /** One for each column, or "auto" for the rest. Otherwise they move when more rows arrive. */
  widths?: readonly string[];
  children: ReactNode;
}

/** Where the columns do not fit, every row becomes a block with one line for each cell. */
export function Table({ label, head, widths, children }: TableProps) {
  return (
    // Positioned, so that text for screen readers scrolls with the table instead of widening the page.
    <div className="@container relative overflow-x-auto">
      <table
        className={cn(
          'w-full border-collapse text-left @max-2xl:block',
          widths && '@2xl:table-fixed',
        )}
        aria-label={label}
      >
        {widths && (
          <colgroup className="@max-2xl:hidden">
            {widths.map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
        )}
        <thead className="@max-2xl:hidden">
          <tr className="border-b border-line bg-canvas/60">{head}</tr>
        </thead>
        <tbody className="@max-2xl:block">{children}</tbody>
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

interface SortableThProps {
  /** `null` while the table is sorted by another column. */
  direction: 'ASC' | 'DESC' | null;
  onSort: () => void;
  children: ReactNode;
}

const SORT_ICONS = { ASC: ArrowUp, DESC: ArrowDown };

export function SortableTh({ direction, onSort, children }: SortableThProps) {
  const Icon = direction ? SORT_ICONS[direction] : ChevronsUpDown;
  return (
    <Th aria-sort={direction ? (direction === 'ASC' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={onSort}
        className={cn(
          '-mx-1.5 flex h-6 items-center gap-1 rounded px-1.5 transition-colors hover:bg-hover hover:text-ink',
          direction && 'text-ink',
        )}
      >
        {children}
        <Icon className="size-3.5 shrink-0" aria-hidden />
      </button>
    </Th>
  );
}

export function Tr({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr
      className={cn(
        'border-b border-line transition-colors last:border-0 hover:bg-hover/50 @max-2xl:block @max-2xl:py-2',
        className,
      )}
      {...props}
    />
  );
}

interface TdProps extends ComponentProps<'td'> {
  /** The heading of the column, shown beside the cell where the columns do not fit. */
  label?: string;
}

export function Td({ label, className, children, ...props }: TdProps) {
  return (
    <td
      data-label={label}
      className={cn(
        'px-4 py-3 sm:px-5 @max-2xl:block @max-2xl:max-w-none @max-2xl:py-1',
        label &&
          '@max-2xl:flex @max-2xl:gap-3 @max-2xl:before:w-24 @max-2xl:before:shrink-0 @max-2xl:before:text-muted @max-2xl:before:content-[attr(data-label)]',
        className,
      )}
      {...props}
    >
      {label ? <div className="min-w-0 @max-2xl:flex-1">{children}</div> : children}
    </td>
  );
}
