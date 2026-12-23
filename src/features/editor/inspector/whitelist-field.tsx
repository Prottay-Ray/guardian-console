import { useState } from 'react';
import { Textarea } from '@/components/ui/field';
import { Segmented } from '@/components/ui/segmented';

type Choice = 'all' | 'some' | 'none';

interface WhitelistFieldProps {
  value: string[] | null;
  onChange: (value: string[] | null) => void;
  disabled: boolean;
}

const entriesOf = (text: string) => [
  ...new Set(
    text
      .split(/[\n,]/)
      .map((entry) => entry.trim())
      .filter(Boolean),
  ),
];

const choiceOf = (value: string[] | null): Choice =>
  value === null ? 'all' : value.length === 0 ? 'none' : 'some';

export function WhitelistField({ value, onChange, disabled }: WhitelistFieldProps) {
  const [known, setKnown] = useState(value);
  const [choice, setChoice] = useState(() => choiceOf(value));
  const [text, setText] = useState(() => value?.join('\n') ?? '');
  if (value !== known) {
    setKnown(value);
    setChoice(choiceOf(value));
    setText(value?.join('\n') ?? '');
  }
  const store = (next: string[] | null) => {
    setKnown(next);
    onChange(next);
  };
  const choose = (next: Choice) => {
    setChoice(next);
    const entries = entriesOf(text);
    if (next === 'all') {
      store(null);
    } else if (next === 'none') {
      store([]);
    } else if (entries.length > 0) {
      store(entries);
    }
  };
  // An empty list means "nothing", so an empty "only these" is not sent.
  const isMissing = choice === 'some' && entriesOf(text).length === 0;
  return (
    <>
      <span className="font-medium">Fields to carry</span>
      <Segmented
        label="Fields to carry"
        value={choice}
        disabled={disabled}
        options={[
          { value: 'all', label: 'Everything' },
          { value: 'some', label: 'Only these' },
          { value: 'none', label: 'Nothing' },
        ]}
        onChange={choose}
      />
      {choice === 'some' && (
        <>
          <Textarea
            aria-label="Fields to carry, one per line"
            aria-invalid={isMissing || undefined}
            value={text}
            disabled={disabled}
            placeholder={'bookingId\nuserId'}
            spellCheck={false}
            className="font-mono text-xs"
            onChange={(event) => {
              setText(event.target.value);
              const entries = entriesOf(event.target.value);
              if (entries.length > 0) {
                store(entries);
              }
            }}
          />
          {isMissing ? (
            <p className="text-xs text-danger">
              Enter at least one field, or choose Nothing. Until then the previous setting stays.
            </p>
          ) : (
            <p className="text-xs text-muted">One field per line</p>
          )}
        </>
      )}
    </>
  );
}
