import { useState } from 'react';
import { cn } from '@/lib/cn';
import { Input, NativeSelect } from './field';

const UNITS = [
  { ms: 1, label: 'ms' },
  { ms: 1000, label: 'seconds' },
  { ms: 60_000, label: 'minutes' },
  { ms: 3_600_000, label: 'hours' },
  { ms: 86_400_000, label: 'days' },
] as const;

const DEFAULT_UNIT = 60_000;

/** The largest unit that shows the value as a whole number, so nothing is rounded. */
function unitFor(ms: number | null): number {
  if (ms === null || ms === 0) {
    return DEFAULT_UNIT;
  }
  return UNITS.findLast((unit) => ms % unit.ms === 0)?.ms ?? 1;
}

interface DurationInputProps {
  id?: string;
  label: string;
  value: number | null;
  onChange: (ms: number | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-describedby'?: string | undefined;
  'aria-invalid'?: true | undefined;
}

/** Edits milliseconds as a number and a unit. An empty number means no value. */
export function DurationInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled,
  className,
  ...aria
}: DurationInputProps) {
  const [unit, setUnit] = useState(() => unitFor(value));
  const [text, setText] = useState(() => (value === null ? '' : String(value / unit)));
  const [known, setKnown] = useState(value);

  // The value changed outside this input, for example through undo.
  if (value !== known) {
    const nextUnit = value !== null && value % unit === 0 ? unit : unitFor(value);
    setKnown(value);
    setUnit(nextUnit);
    setText(value === null ? '' : String(value / nextUnit));
  }

  const commit = (nextText: string, nextUnit: number) => {
    setText(nextText);
    setUnit(nextUnit);
    const amount = Number(nextText);
    const next =
      nextText.trim() === '' || !Number.isFinite(amount) ? null : Math.round(amount * nextUnit);
    setKnown(next);
    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <div className={cn('flex gap-1.5', className)}>
      <Input
        id={id}
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => commit(event.target.value, unit)}
        className="min-w-0 flex-1"
        {...aria}
      />
      <NativeSelect
        aria-label={`${label} unit`}
        value={unit}
        disabled={disabled}
        onChange={(event) => commit(text, Number(event.target.value))}
        className="w-26 shrink-0"
      >
        {UNITS.map((option) => (
          <option key={option.ms} value={option.ms}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
