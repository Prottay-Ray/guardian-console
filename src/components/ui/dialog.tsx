import { X } from 'lucide-react';
import { Dialog as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { useClearMessages } from './use-clear-messages';
import { useFocusReturn } from './use-focus-return';

const FIRST_FIELD = ['input:not([readonly])', '[role=combobox]', 'textarea']
  .map((selector) => `${selector}:not(:disabled)`)
  .join();

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** False when closing would lose something, such as a secret that is shown once. */
  dismissible?: boolean;
  placement?: 'center' | 'right';
  className?: string;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  dismissible = true,
  placement = 'center',
  className,
}: DialogProps) {
  useClearMessages(open);
  const focus = useFocusReturn();
  const keepOpen = (event: Event) => {
    if (!dismissible) {
      event.preventDefault();
    }
  };
  /** Someone who opened a form wants to fill it in, not to land on the close button. */
  const focusFirstField = (event: Event) => {
    focus.remember();
    if (placement !== 'center') {
      return;
    }
    const content = event.currentTarget as HTMLElement;
    const field = content.querySelector<HTMLElement>(FIRST_FIELD);
    if (field) {
      event.preventDefault();
      field.focus();
    }
  };
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 animate-appear bg-overlay" />
        <Primitive.Content
          onOpenAutoFocus={focusFirstField}
          onCloseAutoFocus={focus.giveBack}
          onEscapeKeyDown={keepOpen}
          onInteractOutside={keepOpen}
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed z-50 flex flex-col border border-line bg-surface shadow-floating',
            placement === 'center'
              ? 'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 animate-pop rounded-xl'
              : 'inset-y-0 right-0 w-full max-w-md animate-slide',
            className,
          )}
        >
          <header className="flex items-start gap-3 px-5 pt-4 pb-3">
            <div className="min-w-0 flex-1">
              <Primitive.Title className="text-lg break-words">{title}</Primitive.Title>
              {description && (
                <Primitive.Description asChild>
                  <div className="mt-1 text-muted">{description}</div>
                </Primitive.Description>
              )}
            </div>
            {dismissible && (
              <Primitive.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Close" className="-mt-1 -mr-2">
                  <X aria-hidden />
                </Button>
              </Primitive.Close>
            )}
          </header>
          {children && (
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-4">{children}</div>
          )}
          {footer && (
            <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">
              {footer}
            </footer>
          )}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
