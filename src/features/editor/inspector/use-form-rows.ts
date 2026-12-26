import { useEffect, useRef, useState } from 'react';

export interface FormRow<T> {
  id: number;
  value: T;
}

interface FormRowsOptions<T> {
  /** The rows of the stored expression. */
  stored: readonly T[];
  write: (rows: readonly T[]) => string;
  onChange: (rows: T[]) => void;
}

/**
 * Rows of a form whose expression is the only thing that is stored. The expression has every row,
 * also one that is not finished. So nothing gets lost, and the server refuses the flow until then.
 */
export function useFormRows<T>({ stored, write, onChange }: FormRowsOptions<T>) {
  const source = write(stored);
  const read = () => stored.map((value, id): FormRow<T> => ({ id, value }));
  const [rows, setRows] = useState(read);
  const [known, setKnown] = useState(source);
  const [addedId, setAddedId] = useState<number | null>(null);
  const form = useRef<HTMLDivElement>(null);
  // The expression changed outside this form, for example through undo.
  if (source !== known) {
    setKnown(source);
    setRows(read);
  }
  // Whoever adds a row wants to fill it in.
  useEffect(() => {
    if (addedId !== null) {
      form.current?.querySelector<HTMLElement>(`[data-row="${addedId}"] input`)?.focus();
    }
  }, [addedId]);
  const update = (next: FormRow<T>[]) => {
    const values = next.map((row) => row.value);
    const written = write(values);
    setRows(next);
    setKnown(written);
    if (written !== source) {
      onChange(values);
    }
  };
  return {
    rows,
    /** Goes around the rows, which have their `id` as `data-row`. */
    form,
    add: (value: T) => {
      const id = Math.max(-1, ...rows.map((row) => row.id)) + 1;
      setAddedId(id);
      update([...rows, { id, value }]);
    },
    change: (id: number, value: T) =>
      update(rows.map((row) => (row.id === id ? { id, value } : row))),
    remove: (id: number) => update(rows.filter((row) => row.id !== id)),
  };
}
