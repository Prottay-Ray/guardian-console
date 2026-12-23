import { useState } from 'react';

interface FormValueOptions<T> {
  /** The stored expression. */
  value: string | null;
  onChange: (value: string | null) => void;
  parse: (source: string) => T | null;
  /** Writes only the complete parts of the form. An empty text means no expression. */
  write: (form: T) => string;
  empty: T;
}

/**
 * The expression is the only thing that is stored, and the form is a view of it. Parts that are not
 * complete yet exist only here, so they are never sent.
 */
export function useFormValue<T>({ value, onChange, parse, write, empty }: FormValueOptions<T>) {
  const read = () => (value === null ? empty : (parse(value) ?? empty));
  const [form, setForm] = useState(read);
  const [known, setKnown] = useState(value);
  // The expression changed outside this form, for example through undo.
  if (value !== known) {
    setKnown(value);
    setForm(read);
  }
  const update = (next: T) => {
    const written = write(next) || null;
    setForm(next);
    setKnown(written);
    if (written !== value) {
      onChange(written);
    }
  };
  return [form, update] as const;
}
