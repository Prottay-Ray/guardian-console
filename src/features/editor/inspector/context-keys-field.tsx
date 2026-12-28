import { useState } from 'react';
import { ChipsInput } from '@/components/ui/chips-input';
import { Segmented } from '@/components/ui/segmented';
import { EmptyBox } from './empty-box';

type Choice = 'all' | 'some' | 'none';

interface ContextKeysFieldProps {
  value: string[] | null;
  onChange: (value: string[] | null) => void;
}

/** The server refuses an empty name. An empty list would mean "nothing", which nobody has chosen. */
const UNFINISHED = [''];

const namesIn = (value: string[] | null) => (value ?? []).filter((name) => name.trim() !== '');

const choiceOf = (value: string[] | null): Choice =>
  value === null ? 'all' : value.length === 0 ? 'none' : 'some';

export function ContextKeysField({ value, onChange }: ContextKeysFieldProps) {
  const [known, setKnown] = useState(value);
  const [choice, setChoice] = useState(() => choiceOf(value));
  // Another choice keeps the list, so that coming back to it does not start again.
  const [fields, setFields] = useState(() => namesIn(value));
  if (value !== known) {
    setKnown(value);
    setChoice(choiceOf(value));
    setFields(namesIn(value));
  }
  const store = (next: string[] | null) => {
    setKnown(next);
    onChange(next);
  };
  const choose = (next: Choice) => {
    setChoice(next);
    if (next === 'all') {
      store(null);
    } else if (next === 'none') {
      store([]);
    } else {
      store(fields.length > 0 ? fields : UNFINISHED);
    }
  };
  const isMissing = choice === 'some' && fields.length === 0;
  return (
    <>
      <span className="font-medium">Context to keep</span>
      <Segmented
        label="Context to keep"
        value={choice}
        options={[
          { value: 'all', label: 'Everything' },
          { value: 'some', label: 'Only these' },
          { value: 'none', label: 'Nothing' },
        ]}
        onChange={choose}
      />
      {/* As tall for every choice, so that nothing below moves. */}
      <div className="flex min-h-28 flex-col gap-1.5">
        {choice === 'some' ? (
          <>
            <ChipsInput
              aria-label="Context to keep"
              aria-invalid={isMissing || undefined}
              itemName="field"
              values={fields}
              placeholder="bookingId, userId"
              className="min-h-18.5"
              onChange={(next) => {
                setFields(next);
                store(next.length > 0 ? next : UNFINISHED);
              }}
            />
            {isMissing ? (
              <p className="text-xs text-danger">Enter at least one field, or choose Nothing.</p>
            ) : (
              <p className="text-xs text-muted">Press Enter or type a comma after each field.</p>
            )}
          </>
        ) : (
          <EmptyBox>
            {choice === 'all'
              ? 'The next stage gets every field.'
              : 'The next stage gets no fields.'}
          </EmptyBox>
        )}
      </div>
    </>
  );
}
