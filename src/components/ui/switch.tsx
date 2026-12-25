import { Switch as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

interface SwitchProps extends ComponentProps<typeof Primitive.Root> {
  /** Ignores changes meanwhile. It stays enabled, because a disabled switch loses the focus. */
  pending?: boolean;
}

export function Switch({ pending = false, onCheckedChange, className, ...props }: SwitchProps) {
  return (
    <Primitive.Root
      aria-disabled={pending || undefined}
      onCheckedChange={pending ? undefined : onCheckedChange}
      className={cn(
        'h-5 w-9 shrink-0 rounded-full bg-line-strong p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50 data-[state=checked]:bg-accent',
        className,
      )}
      {...props}
    >
      <Primitive.Thumb className="block size-4 rounded-full bg-surface shadow-raised transition-transform data-[state=checked]:translate-x-4" />
    </Primitive.Root>
  );
}
