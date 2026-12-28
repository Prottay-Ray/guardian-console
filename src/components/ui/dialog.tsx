import { X } from 'lucide-react';
import { Dialog as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { focusField, focusStart, goBackFromStart } from './first-field';
import { useClearMessages } from './use-clear-messages';
import { useFocusReturn } from './use-focus-return';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Stays in sight below a long content, such as whether something has arrived. */
  status?: ReactNode;
  footer?: ReactNode;
  /** False when closing would lose something, such as a secret that is shown once. */
  dismissible?: boolean;
  placement?: 'center' | 'right';
  /** For something to read from the top, even if there is a field further down. */
  startsAtTitle?: boolean;
  className?: string;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  status,
  footer,
  dismissible = true,
  placement = 'center',
  startsAtTitle = placement === 'right',
  className,
}: DialogProps) {
  useClearMessages(open);
  const focus = useFocusReturn();
  const keepOpen = (event: Event) => {
    if (!dismissible) {
      event.preventDefault();
    }
  };
  const focusOnOpen = (event: Event) => {
    focus.remember();
    if (startsAtTitle) {
      focusStart(event);
    } else {
      focusField(event);
    }
  };
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 animate-appear bg-overlay" />
        <Primitive.Content
          onOpenAutoFocus={focusOnOpen}
          onCloseAutoFocus={focus.giveBack}
          onEscapeKeyDown={keepOpen}
          onInteractOutside={keepOpen}
          onKeyDown={goBackFromStart}
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed z-50 flex flex-col border border-line bg-surface shadow-floating outline-none',
            // At 400 % there is no room for a part that scrolls between two that stay, so all of it scrolls.
            '[@media(max-height:20rem)]:overflow-y-auto',
            placement === 'center'
              ? 'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 animate-pop rounded-xl'
              : 'inset-y-0 right-0 w-full max-w-md animate-slide',
            className,
          )}
        >
          <header className={cn('px-5 pt-4 pb-3', dismissible && 'pr-14')}>
            <Primitive.Title className="text-lg break-words">{title}</Primitive.Title>
            {description && (
              <Primitive.Description asChild>
                <div className="mt-1 text-muted">{description}</div>
              </Primitive.Description>
            )}
          </header>
          {children && (
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-4 [@media(max-height:20rem)]:flex-none [@media(max-height:20rem)]:overflow-visible">
              {children}
            </div>
          )}
          {status && <div className="border-t border-line px-5 py-3">{status}</div>}
          {footer && (
            <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">
              {footer}
            </footer>
          )}
          {/* After everything else, so that the keyboard gets to what the dialog is for first. */}
          {dismissible && (
            <Primitive.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close"
                className="absolute top-3 right-3"
              >
                <X aria-hidden />
              </Button>
            </Primitive.Close>
          )}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
