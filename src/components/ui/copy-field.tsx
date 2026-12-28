import { Check, Copy } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from './button';

interface CopyFieldProps {
  label: string;
  value: string;
  /** What it is good for, when the label does not say it. */
  hint?: string;
}

export function CopyField({ label, value, hint }: CopyFieldProps) {
  const id = useId();
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
    } catch {
      setState('failed');
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          readOnly
          aria-describedby={hint && `${id}-hint`}
          value={value}
          onFocus={(event) => event.target.select()}
          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-canvas px-2.5 font-mono text-xs"
        />
        <Button onClick={copy} aria-label={`Copy ${label.toLowerCase()}`}>
          {state === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
          {state === 'copied' ? 'Copied' : 'Copy'}
        </Button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      <p aria-live="polite" className="text-xs text-danger empty:hidden">
        {state === 'failed'
          ? 'Copying is blocked by the browser. Select the text and copy it.'
          : ''}
      </p>
    </div>
  );
}
