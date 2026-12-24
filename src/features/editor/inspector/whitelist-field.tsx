import { useState } from 'react';
import { ChipsInput } from '@/components/ui/chips-input';
import { Segmented } from '@/components/ui/segmented';
import { EmptyBox } from './empty-box';

type Choice = 'all' | 'some' | 'none';

interface WhitelistFieldProps {
  value: string[] | null;
  onChange: (value: string[] | null) => void;
  disabled: boolean;
}

const choiceOf = (value: string[] | null): Choice =>
  value === null ? 'all' : value.length === 0 ? 'none' : 'some';

export function WhitelistField({ value, onChange, disabled }: WhitelistFieldProps) {
  const [known, setKnown] = useState(value);
  const [choice, setChoice] = useState(() => choiceOf(value));
  // Another choice keeps the list, so that coming back to it does not start again.
  const [fields, setFields] = useState(value ?? []);
  if (value !== known) {
    setKnown(value);
    setChoice(choiceOf(value));
    setFields(value ?? []);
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
    } else if (fields.length > 0) {
      store(fields);
    }
  };
  // An empty list means "nothing", so an empty "only these" is not sent.
  const isMissing = choice === 'some' && fields.length === 0;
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
      {/* As tall for every choice, so that nothing below moves. */}
      <div className="flex min-h-28 flex-col gap-1.5">
        {choice === 'some' ? (
          <>
            <ChipsInput
              aria-label="Fields to carry"
              aria-invalid={isMissing || undefined}
              itemName="field"
              values={fields}
              disabled={disabled}
              placeholder="bookingId, userId"
              className="min-h-18.5"
              onChange={(next) => {
                setFields(next);
                if (next.length > 0) {
                  store(next);
                }
              }}
            />
            {isMissing ? (
              <p className="text-xs text-danger">
                Enter at least one field, or choose Nothing. Until then the previous setting stays.
              </p>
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
