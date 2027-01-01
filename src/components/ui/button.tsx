import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ComponentProps, MouseEvent } from 'react';
import { cn } from '@/lib/cn';
import { focusClicked } from '@/lib/focus';

const buttonStyles = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-ink text-surface shadow-raised hover:bg-ink/85',
        secondary:
          'border border-line-medium bg-surface text-ink shadow-raised hover:border-line-strong hover:bg-hover',
        ghost: 'text-ink hover:bg-hover',
        danger: 'bg-danger text-surface shadow-raised hover:bg-danger/85',
        /** For what is meant to happen, but reaches real users. */
        warning: 'bg-warning text-surface shadow-raised hover:bg-warning/85',
      },
      size: {
        md: 'h-8 px-3 text-sm',
        sm: 'h-7 px-2 text-xs',
        /** For the one decision that a page is about. */
        lg: 'h-10 px-5 text-base',
        icon: 'size-8',
        iconSm: 'size-6',
      },
    },
    // An icon alone is as dark as a heading, so it steps back until it is needed.
    compoundVariants: [
      { variant: 'ghost', size: ['icon', 'iconSm'], className: 'text-muted hover:text-ink' },
    ],
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonStyles> {
  asChild?: boolean;
  /** Ignores clicks meanwhile. It stays enabled, because a disabled button loses the focus. */
  pending?: boolean;
  /**
   * The ID of a text that says why this is not possible yet. The button ignores clicks, but keeps its place
   * for the keyboard, so that a screen reader finds the reason.
   */
  blockedBy?: string | undefined;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  pending = false,
  blockedBy,
  disabled,
  onClick,
  children,
  ...props
}: ButtonProps) {
  const classes = cn(buttonStyles({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} onClick={onClick} {...props}>
        {children}
      </Slot.Root>
    );
  }
  const isIdle = pending || blockedBy !== undefined;
  const click = (event: MouseEvent<HTMLButtonElement>) => {
    if (isIdle) {
      event.preventDefault();
      return;
    }
    focusClicked(event);
    onClick?.(event);
  };
  return (
    <button
      type="button"
      className={classes}
      disabled={disabled && !pending}
      aria-disabled={isIdle || undefined}
      aria-describedby={blockedBy}
      aria-busy={pending || undefined}
      onClick={click}
      {...props}
    >
      {pending && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
