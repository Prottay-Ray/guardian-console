import { AlertDialog as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { Button } from './button';
import { useClearMessages } from './use-clear-messages';
import { useFocusReturn } from './use-focus-return';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  /** A field to fill in, such as a comment. */
  field?: ReactNode;
  confirmLabel: string;
  /** Where "Cancel" could also mean what the dialog is about. */
  cancelLabel?: string;
  onConfirm: () => void;
  pending?: boolean;
  /** `danger` for what loses something, `warning` for what reaches real users. */
  tone?: 'primary' | 'warning' | 'danger';
  error?: ReactNode;
  /** Something to say that is no error, or that already looks like one. */
  notice?: ReactNode;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  field,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  pending = false,
  tone = 'primary',
  error,
  notice,
}: ConfirmDialogProps) {
  useClearMessages(open);
  const focus = useFocusReturn();
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 animate-appear bg-overlay" />
        <Primitive.Content
          onOpenAutoFocus={focus.remember}
          onCloseAutoFocus={focus.giveBack}
          className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 animate-pop rounded-xl border border-line bg-surface shadow-floating"
        >
          <div className="px-5 py-4">
            <Primitive.Title className="text-lg">{title}</Primitive.Title>
            <Primitive.Description asChild>
              <div className="mt-1.5 flex flex-col gap-2 text-muted">{children}</div>
            </Primitive.Description>
            {field && <div className="mt-4">{field}</div>}
            {notice && <div className="mt-3 empty:hidden">{notice}</div>}
            {error && (
              <div role="alert" className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-danger">
                {error}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
            <Primitive.Cancel asChild>
              <Button disabled={pending}>{cancelLabel}</Button>
            </Primitive.Cancel>
            {/* Not Primitive.Action: that closes the dialog before the request has finished. */}
            <Button variant={tone} pending={pending} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
