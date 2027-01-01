import { useMemo, useRef, useState } from 'react';
import { SearchInput } from '@/components/ui/search-input';
import { TextButton } from '@/components/ui/text-link';
import { ChosenReach } from './chosen-reach';
import { findGroups, reachGroups } from './reach-groups';
import { ReachGroupItem } from './reach-group-item';
import type { ReachChoiceState } from './use-reach';

/** Longer lists get a search box. */
const FITS_AT_A_GLANCE = 8;
/** Nobody reads further, and thousands of them would make every click slow. */
const MAX_GROUPS = 50;

/** Projects with their flows below them, and beside them what was chosen. */
export function ReachPicker({ choosable, reach, onChange }: ReachChoiceState) {
  const [search, setSearch] = useState('');
  const chosen = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => reachGroups(choosable), [choosable]);
  const found = findGroups(groups, search);
  const shown = found.slice(0, MAX_GROUPS);
  if (groups.length === 0) {
    return <p className="ml-6 text-muted">You do not have access to a project or flow yet.</p>;
  }
  return (
    <div className="@container sm:ml-6">
      <div className="grid gap-3 @xl:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="flex min-w-0 flex-col gap-2">
          {groups.length + choosable.flows.length > FITS_AT_A_GLANCE && (
            <SearchInput
              label="Search projects and flows"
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
          <TextButton className="sr-only focus:not-sr-only" onClick={() => chosen.current?.focus()}>
            Skip the list of projects
          </TextButton>
          <div className="max-h-80 overflow-y-auto rounded-md border border-line">
            <ul aria-label="Projects and flows" className="divide-y divide-line">
              {shown.map((it) => (
                <ReachGroupItem
                  // A search decides anew what is open.
                  key={`${it.group.id} ${search}`}
                  found={it}
                  startsOpen={it.hasMatchingFlows || groups.length === 1}
                  choosable={choosable}
                  reach={reach}
                  onChange={onChange}
                />
              ))}
            </ul>
            {shown.length < found.length && (
              <p className="border-t border-line px-3 py-2 text-xs text-muted">
                {found.length - shown.length} more projects. Search to find them.
              </p>
            )}
            {found.length === 0 && (
              <p role="status" className="px-3 py-2 text-muted">
                Nothing found
              </p>
            )}
          </div>
        </div>
        <ChosenReach ref={chosen} groups={groups} reach={reach} onChange={onChange} />
      </div>
    </div>
  );
}
