import { Switch as Primitive } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface SwitchProps extends ComponentProps<typeof Primitive.Root> {
  /** Ignores changes meanwhile. It stays enabled, because a disabled switch loses the focus. */
  pending?: boolean;
}

/** The switch alone, for a table that says elsewhere what it is for. It needs an `aria-label`. */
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

interface SwitchFieldProps extends Omit<SwitchProps, 'id' | 'aria-describedby'> {
  label: string;
  hint?: ReactNode;
}

/** A switch with its words, which switch it as well. */
export function SwitchField({ label, hint, ...props }: SwitchFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className={cn('font-medium', !props.disabled && 'cursor-pointer')}>
          {label}
        </label>
        {hint && (
          <div id={hintId} className="flex flex-col gap-1 text-xs text-muted">
            {hint}
          </div>
        )}
      </div>
      <Switch id={id} aria-describedby={hint ? hintId : undefined} {...props} />
    </div>
  );
}
