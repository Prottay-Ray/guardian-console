import { RadioGroup } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useSlidingMark } from '@/lib/motion';

interface SegmentedProps<T extends string> {
  label: string;
  value: T | null;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

/** A radio group drawn as one row of buttons. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  className,
}: SegmentedProps<T>) {
  const mark = useSlidingMark(value);
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value ?? ''}
      onValueChange={(next) => onChange(next as T)}
      disabled={disabled}
      orientation="horizontal"
      className={cn('relative isolate inline-flex rounded-md bg-hover p-0.5', className)}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className="relative flex h-7 flex-1 items-center justify-center gap-1.5 rounded px-2.5 text-xs font-medium whitespace-nowrap text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-60 data-[state=checked]:text-ink"
        >
          {option.value === value && (
            <span
              ref={mark}
              className="absolute inset-0 -z-1 rounded bg-surface shadow-raised ring-1 ring-line-strong dark:bg-line"
            />
          )}
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
