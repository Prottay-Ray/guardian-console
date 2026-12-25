import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { focusClicked } from '@/lib/focus';

/** For router links. Use `TextButton` for something that does not lead to another page. */
export const textLink = cva('text-left underline-offset-2', {
  variants: {
    variant: {
      /** Within a sentence, where only the line shows that it is a link. */
      inline: 'underline decoration-line-strong hover:decoration-current',
      /** The name of a thing, which opens it. */
      title: 'font-medium break-words hover:underline',
      plain: 'hover:underline',
      muted: 'break-words text-muted hover:text-ink hover:underline',
    },
  },
  defaultVariants: { variant: 'inline' },
});

type TextButtonProps = ComponentProps<'button'> & VariantProps<typeof textLink>;

export function TextButton({ variant, className, onClick, ...props }: TextButtonProps) {
  return (
    <button
      type="button"
      className={cn(textLink({ variant }), className)}
      onClick={(event) => {
        focusClicked(event);
        onClick?.(event);
      }}
      {...props}
    />
  );
}
