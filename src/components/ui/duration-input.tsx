import { useState } from 'react';
import { cn } from '@/lib/cn';
import { NumberInput } from './number-input';
import { Select } from './select';

const UNITS = [
  { value: 1, label: 'ms' },
  { value: 1000, label: 'seconds' },
  { value: 60_000, label: 'minutes' },
  { value: 3_600_000, label: 'hours' },
  { value: 86_400_000, label: 'days' },
];

const DEFAULT_UNIT = 60_000;

/** The largest unit that shows the value as a whole number, so nothing is rounded. */
function unitFor(ms: number | null, units: typeof UNITS): number {
  if (ms === null || ms === 0) {
    return DEFAULT_UNIT;
  }
  return units.findLast((unit) => ms % unit.value === 0)?.value ?? 1;
}

interface DurationInputProps {
  id?: string;
  label: string;
  value: number | null;
  onChange: (ms: number | null) => void;
  /** The longest time that makes sense. The buttons stop there, and units for longer times are left out. */
  max?: number;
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
  max = Infinity,
  placeholder,
  disabled,
  className,
  ...aria
}: DurationInputProps) {
  const units = UNITS.filter((it) => it.value < max);
  const [unit, setUnit] = useState(() => unitFor(value, units));
  const [text, setText] = useState(() => (value === null ? '' : String(value / unit)));
  const [known, setKnown] = useState(value);

  // The value or its limit changed outside this input, for example through undo.
  const hasUnit = units.some((it) => it.value === unit);
  if (value !== known || !hasUnit) {
    const fits = hasUnit && value !== null && value % unit === 0;
    const nextUnit = fits ? unit : unitFor(value, units);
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
      <NumberInput
        id={id}
        value={text}
        max={max / unit}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(next) => commit(next, unit)}
        className="min-w-0 flex-1"
        {...aria}
      />
      <Select
        aria-label={`${label} unit`}
        value={unit}
        options={units}
        disabled={disabled ?? false}
        onChange={(next) => commit(text, next)}
        className="w-26 shrink-0"
      />
    </div>
  );
}
