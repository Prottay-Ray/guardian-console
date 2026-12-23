import { Check } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

const markStyles =
  'size-4 shrink-0 appearance-none border border-line-strong bg-surface transition-colors enabled:cursor-pointer enabled:not-checked:hover:border-ink disabled:cursor-not-allowed disabled:opacity-60';

interface ChoiceProps extends Omit<ComponentProps<'input'>, 'type' | 'className'> {
  label: ReactNode;
  hint?: ReactNode;
}

function Choice({ label, hint, children }: Pick<ChoiceProps, 'label' | 'hint' | 'children'>) {
  return (
    <label className="flex items-start gap-2 has-enabled:cursor-pointer">
      {children}
      <span className="min-w-0">
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function Checkbox({ label, hint, ...props }: ChoiceProps) {
  return (
    <Choice label={label} hint={hint}>
      <span className="relative mt-0.5 flex">
        <input
          type="checkbox"
          className={cn(markStyles, 'peer rounded checked:border-accent checked:bg-accent')}
          {...props}
        />
        <Check
          className="pointer-events-none absolute inset-0.5 hidden size-3 text-surface peer-checked:block"
          strokeWidth={3}
          aria-hidden
        />
      </span>
    </Choice>
  );
}

export function Radio({ label, hint, ...props }: ChoiceProps) {
  return (
    <Choice label={label} hint={hint}>
      <input
        type="radio"
        className={cn(markStyles, 'mt-0.5 rounded-full checked:border-5 checked:border-accent')}
        {...props}
      />
    </Choice>
  );
}

interface RadioGroupProps {
  legend: string;
  /** For a group whose heading on the page already says the same. */
  hideLegend?: boolean;
  disabled?: boolean;
  children: ReactNode;
}

/** Radio buttons below each other, for choices that need an explanation. */
export function RadioGroup({ legend, hideLegend = false, disabled, children }: RadioGroupProps) {
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className={hideLegend ? 'sr-only' : 'mb-1 font-medium'}>{legend}</legend>
      {children}
    </fieldset>
  );
}
