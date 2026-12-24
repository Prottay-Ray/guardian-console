import { Search } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { Input } from './field';

interface SearchInputProps extends Omit<ComponentProps<'input'>, 'type'> {
  /** Also the placeholder, because a filter has no visible label. */
  label: string;
}

export function SearchInput({ label, className, ...props }: SearchInputProps) {
  return (
    <div className={cn('relative', className)}>
      <Search
        className="pointer-events-none absolute inset-y-0 left-2.5 my-auto size-4 text-muted"
        aria-hidden
      />
      <Input type="search" aria-label={label} placeholder={label} className="pl-8" {...props} />
    </div>
  );
}
