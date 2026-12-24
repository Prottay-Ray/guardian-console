import { useId, useRef, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { CopyButton } from './copy-button';

/** The look that all controls share that hold a value. */
export const controlStyles =
  'border-line-strong bg-surface text-ink placeholder:text-muted aria-invalid:border-danger w-full rounded-md border px-2.5 text-sm transition-colors enabled:hover:border-ink focus-visible:border-accent focus-visible:-outline-offset-1 aria-invalid:enabled:hover:border-danger disabled:cursor-not-allowed disabled:opacity-60';

/** The same look for a box that holds a control together with its buttons. */
export const controlGroupStyles =
  'border-line-strong bg-surface text-ink has-[input:enabled]:hover:border-ink has-[input:focus-visible]:border-accent has-[input:focus-visible]:outline-accent has-[[aria-invalid]]:border-danger w-full rounded-md border transition-colors has-[input:disabled]:opacity-60 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-1';

interface CopyProps {
  /** False where the text is too short-lived or the field too small for a copy button. */
  canCopy?: boolean;
}

/** A text field. Text can be copied with a button, but not a password or a search. */
export function Input({
  type = 'text',
  canCopy = type === 'text',
  placeholder = ' ',
  className,
  ...props
}: ComponentProps<'input'> & CopyProps) {
  const look = cn(controlStyles, 'h-8', canCopy && 'not-placeholder-shown:pr-8', className);
  const field = <input type={type} placeholder={placeholder} className={look} {...props} />;
  return canCopy ? <WithCopy>{field}</WithCopy> : field;
}

export function Textarea({
  canCopy = true,
  placeholder = ' ',
  className,
  ...props
}: ComponentProps<'textarea'> & CopyProps) {
  const look = cn(
    controlStyles,
    'min-h-18 py-1.5',
    canCopy && 'not-placeholder-shown:pr-8',
    className,
  );
  const field = <textarea placeholder={placeholder} className={look} {...props} />;
  return canCopy ? <WithCopy>{field}</WithCopy> : field;
}

/** The button is only there while the field has text, which is when no placeholder shows. */
function WithCopy({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="relative flex w-full min-w-0 has-placeholder-shown:[&>button]:hidden">
      {children}
      {/* Selecting and copying does the same with the keyboard, so this is only for the pointer. */}
      <CopyButton
        aria-hidden
        tabIndex={-1}
        className="absolute top-1 right-1"
        getText={() => box.current?.querySelector<HTMLInputElement>('input, textarea')?.value ?? ''}
      />
    </div>
  );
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
