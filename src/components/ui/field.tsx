import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** The look that all controls share that hold a value. */
export const controlStyles =
  'border-line-strong bg-surface text-ink placeholder:text-muted aria-invalid:border-danger w-full rounded-md border px-2.5 text-sm transition-colors enabled:hover:border-ink focus-visible:border-accent focus-visible:-outline-offset-1 aria-invalid:enabled:hover:border-danger disabled:cursor-not-allowed disabled:opacity-60';

/** The same look for a box that holds a control together with its buttons. */
export const controlGroupStyles =
  'border-line-strong bg-surface text-ink has-[input:enabled]:hover:border-ink has-[input:focus-visible]:border-accent has-[input:focus-visible]:outline-accent has-[[aria-invalid]]:border-danger w-full rounded-md border transition-colors has-[input:disabled]:opacity-60 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-1';

export function Input({ type = 'text', className, ...props }: ComponentProps<'input'>) {
  return <input type={type} className={cn(controlStyles, 'h-8', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(controlStyles, 'min-h-18 py-1.5', className)} {...props} />;
}

interface FieldControlProps {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/** Connects a label, hint and error to one control. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const hasError = error !== undefined && error !== null && error !== false && error !== '';
  const describedBy = [hint ? hintId : null, hasError ? errorId : null].filter(Boolean).join(' ');
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': hasError || undefined,
      })}
      {hint && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {hasError && (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
