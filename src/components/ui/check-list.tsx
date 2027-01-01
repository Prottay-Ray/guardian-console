import { useState, type ReactNode } from 'react';
import { Checkbox } from './choice';
import { SearchInput } from './search-input';

interface CheckListItem {
  id: number;
  name: string;
  hint?: ReactNode;
}

interface CheckListProps {
  /** Says what the list is, for screen readers. */
  label: string;
  searchLabel: string;
  items: readonly CheckListItem[];
  chosen: readonly number[];
  onChange: (chosen: number[]) => void;
}

/** Longer lists get a search box. */
const FITS_AT_A_GLANCE = 8;
/** Nobody reads further, and thousands of them would make every click slow. */
const MAX_SHOWN = 50;

/** To choose several things of a list. What is chosen never hides, so that nobody forgets it. */
export function CheckList({ label, searchLabel, items, chosen, onChange }: CheckListProps) {
  const [search, setSearch] = useState('');
  const wanted = search.trim().toLowerCase();
  const matching = items.filter(({ name }) => name.toLowerCase().includes(wanted));
  const first = new Set(matching.slice(0, MAX_SHOWN));
  const shown = items.filter((it) => first.has(it) || chosen.includes(it.id));
  const hidden = matching.filter((it) => !shown.includes(it)).length;
  return (
    <div className="flex flex-col gap-2">
      {items.length > FITS_AT_A_GLANCE && (
        <SearchInput
          label={searchLabel}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            // Within a form, Enter would send it. Here it only means "search".
            if (event.key === 'Enter') {
              event.preventDefault();
            }
          }}
        />
      )}
      <div
        role="group"
        aria-label={label}
        className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-md border border-line px-3 py-2.5"
      >
        {shown.map(({ id, name, hint }) => (
          <Checkbox
            key={id}
            label={<span className="wrap-anywhere">{name}</span>}
            hint={hint}
            checked={chosen.includes(id)}
            onChange={({ target }) =>
              onChange(target.checked ? [...chosen, id] : chosen.filter((it) => it !== id))
            }
          />
        ))}
        {matching.length === 0 && (
          <p role="status" className="text-muted">
            Nothing found
          </p>
        )}
        {hidden > 0 && <p className="text-xs text-muted">{hidden} more. Search to find them.</p>}
      </div>
    </div>
  );
}
