import { X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import { CopyButton } from './copy-button';
import { controlGroupStyles } from './field';

interface ChipsInputProps {
  id?: string;
  values: readonly string[];
  onChange: (values: string[]) => void;
  /** Says what one entry is, such as "field". */
  itemName: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string | undefined;
  'aria-invalid'?: true | undefined;
}

const SEPARATOR = /[,\n]/;

/** A list of short texts. Enter, a comma or leaving the field turns what was typed into a chip. */
export function ChipsInput({
  values,
  onChange,
  itemName,
  placeholder,
  disabled = false,
  className,
  ...control
}: ChipsInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');

  const add = (texts: readonly string[]) => {
    const next = [
      ...new Set([...values, ...texts.map((text) => text.trim()).filter((text) => text !== '')]),
    ];
    if (next.length > values.length) {
      onChange(next);
    }
  };
  const type = (text: string) => {
    const parts = text.split(SEPARATOR);
    setDraft(parts.pop() ?? '');
    add(parts);
  };
  const finish = () => {
    add([draft]);
    setDraft('');
  };
  const remove = (value: string) => {
    onChange(values.filter((it) => it !== value));
    input.current?.focus();
  };
  const handleKey = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    const isSaving = event.key === 's' && (event.metaKey || event.ctrlKey);
    if (event.key === 'Enter') {
      event.preventDefault();
      finish();
    } else if (isSaving) {
      finish();
    } else if (event.key === 'Backspace' && draft === '' && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          input.current?.focus();
        }
      }}
      className={cn(
        controlGroupStyles,
        'relative flex min-h-8 cursor-text flex-wrap content-start gap-1 p-1',
        values.length > 0 && 'pr-8',
        className,
      )}
    >
      {values.length > 0 && (
        <ul className="contents">
          {values.map((value) => (
            <li
              key={value}
              className="flex h-6 max-w-full min-w-0 animate-pop cursor-default items-center rounded bg-hover pl-2 font-mono text-xs"
            >
              <span className="truncate" title={value}>
                {value}
              </span>
              <button
                type="button"
                aria-label={`Remove ${value}`}
                disabled={disabled}
                onClick={() => remove(value)}
                className="flex size-6 shrink-0 items-center justify-center rounded text-muted transition-colors enabled:hover:text-danger disabled:cursor-not-allowed"
              >
                <X className="size-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        value={draft}
        disabled={disabled}
        placeholder={values.length === 0 ? placeholder : `Add a ${itemName}`}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => type(event.target.value)}
        onPaste={(event) => {
          // The browser would join the lines before anyone could tell them apart.
          const text = event.clipboardData.getData('text');
          if (SEPARATOR.test(text)) {
            event.preventDefault();
            add([draft, ...text.split(SEPARATOR)]);
            setDraft('');
          }
        }}
        onKeyDown={handleKey}
        onBlur={finish}
        className="h-6 min-w-24 flex-1 bg-transparent px-1.5 font-mono text-xs outline-none placeholder:text-muted disabled:cursor-not-allowed"
        {...control}
      />
      {values.length > 0 && (
        <CopyButton
          aria-label={`Copy every ${itemName}`}
          getText={() => values.join(', ')}
          className="absolute top-1 right-1"
        />
      )}
    </div>
  );
}
