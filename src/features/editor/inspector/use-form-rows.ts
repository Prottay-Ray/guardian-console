import { useState } from 'react';

export interface FormRow<T> {
  id: number;
  /** What the form shows. */
  draft: T;
  /** The last complete version, which is what the expression contains. Null for a new row. */
  stored: T | null;
}

interface FormRowsOptions<T> {
  /** The rows of the stored expression. */
  stored: readonly T[];
  isComplete: (row: T) => boolean;
  write: (rows: readonly T[]) => string;
  onChange: (rows: T[]) => void;
}

/**
 * Rows of a form whose expression is the only thing that is stored. A row that is only half edited
 * keeps its last complete version in the expression, so an unfinished edit never removes a check.
 */
export function useFormRows<T>({ stored, isComplete, write, onChange }: FormRowsOptions<T>) {
  const source = write(stored);
  const read = () => stored.map((row, id): FormRow<T> => ({ id, draft: row, stored: row }));
  const [rows, setRows] = useState(read);
  const [known, setKnown] = useState(source);
  // The expression changed outside this form, for example through undo.
  if (source !== known) {
    setKnown(source);
    setRows(read);
  }
  const update = (next: FormRow<T>[]) => {
    const complete = next.flatMap((row) => (row.stored === null ? [] : [row.stored]));
    const written = write(complete);
    setRows(next);
    setKnown(written);
    if (written !== source) {
      onChange(complete);
    }
  };
  return {
    rows,
    add: (draft: T) => {
      const id = Math.max(-1, ...rows.map((row) => row.id)) + 1;
      update([...rows, { id, draft, stored: isComplete(draft) ? draft : null }]);
    },
    change: (id: number, draft: T) =>
      update(
        rows.map((row) =>
          row.id === id ? { id, draft, stored: isComplete(draft) ? draft : row.stored } : row,
        ),
      ),
    remove: (id: number) => update(rows.filter((row) => row.id !== id)),
  };
}
