import { useId, useState, type ReactNode } from 'react';
import { Checkbox, Radio, RadioGroup } from '@/components/ui/choice';
import { SearchInput } from '@/components/ui/search-input';
import { plural } from '@/lib/format';
import type { Choosable, Reach } from './reach';
import type { ReachChoiceState } from './use-reach';

/** Longer lists get a search box. */
const FITS_AT_A_GLANCE = 8;
/** Nobody reads further, and thousands of them would make every click slow. */
const MAX_SHOWN = 50;

/** What an agent can reach. The narrow choice comes first. */
export function ReachChoice({ choosable, reach, onChange }: ReachChoiceState) {
  const name = useId();
  return (
    <RadioGroup legend="What it can reach">
      <Radio
        name={name}
        label="Only what I choose"
        checked={!reach.allFlows}
        onChange={() => onChange({ ...reach, allFlows: false })}
      />
      {!reach.allFlows && <ReachLists choosable={choosable} reach={reach} onChange={onChange} />}
      <Radio
        name={name}
        label="All my flows, also later ones"
        hint="Every project and flow that you can reach now, and every one that you get access to while the token works."
        checked={reach.allFlows}
        onChange={() => onChange({ ...reach, allFlows: true })}
      />
    </RadioGroup>
  );
}

function ReachLists({ choosable: { projects, flows }, reach, onChange }: ReachChoiceState) {
  const [search, setSearch] = useState('');
  const wanted = search.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(wanted);
  const projectItems = projects
    .filter(({ name }) => matches(name))
    .map(({ id, name }) => ({ id, name }));
  const flowItems = flows
    .filter(({ name, project }) => matches(name) || matches(project.name))
    .toSorted((a, b) => a.name.localeCompare(b.name))
    .map((flow) => ({ id: flow.id, name: flow.name, hint: placeOf(flow, reach) }));
  if (projects.length + flows.length === 0) {
    return <p className="ml-6 text-muted">You do not have access to a project or flow yet.</p>;
  }
  return (
    <div className="ml-6 flex flex-col gap-2">
      {projects.length + flows.length > FITS_AT_A_GLANCE && (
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
      <div className="flex max-h-60 flex-col gap-3 overflow-y-auto rounded-md bg-hover px-3 py-2">
        <CheckList
          title="Projects, with all of their flows, also later ones"
          items={projectItems}
          chosen={reach.projectIds}
          onChange={(projectIds) => onChange({ ...reach, projectIds })}
        />
        <CheckList
          title="Single flows"
          items={flowItems}
          chosen={reach.flowIds}
          onChange={(flowIds) => onChange({ ...reach, flowIds })}
        />
        {projectItems.length + flowItems.length === 0 && (
          <p role="status" className="text-muted">
            Nothing found
          </p>
        )}
      </div>
      {/* The search can hide what is chosen, so this says it in any case. */}
      <p role="status" className="text-xs text-muted">
        {chosenText(reach)}
      </p>
    </div>
  );
}

function placeOf({ project, status }: Choosable['flows'][number], { projectIds }: Reach): string {
  if (projectIds.includes(project.id)) {
    return `Already covered by the project ${project.name}`;
  }
  return `In ${project.name}${status === 'ARCHIVED' ? ', archived' : ''}`;
}

function chosenText({ projectIds, flowIds }: Reach): string {
  const parts = [
    projectIds.length > 0 && plural(projectIds.length, 'project'),
    flowIds.length > 0 && plural(flowIds.length, 'single flow'),
  ].filter((part) => part !== false);
  return parts.length === 0 ? 'Nothing chosen yet' : `Chosen: ${parts.join(' and ')}`;
}

interface CheckListProps {
  title: string;
  items: readonly { id: number; name: string; hint?: ReactNode }[];
  chosen: readonly number[];
  onChange: (chosen: number[]) => void;
}

function CheckList({ title, items, chosen, onChange }: CheckListProps) {
  const titleId = useId();
  if (items.length === 0) {
    return null;
  }
  const shown = items.filter(({ id }, index) => index < MAX_SHOWN || chosen.includes(id));
  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-1.5">
      <p id={titleId} className="text-xs font-medium text-muted">
        {title}
      </p>
      {shown.map(({ id, name, hint }) => (
        <Checkbox
          key={id}
          label={<span className="wrap-anywhere">{name}</span>}
          hint={hint && <span className="wrap-anywhere">{hint}</span>}
          checked={chosen.includes(id)}
          onChange={(event) =>
            onChange(event.target.checked ? [...chosen, id] : chosen.filter((it) => it !== id))
          }
        />
      ))}
      {shown.length < items.length && (
        <p className="text-xs text-muted">
          {items.length - shown.length} more. Search to find them.
        </p>
      )}
    </div>
  );
}
