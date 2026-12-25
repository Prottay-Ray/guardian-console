import { useId, useState } from 'react';
import type { Project } from '@/api/types';
import { Checkbox, Radio, RadioGroup } from '@/components/ui/choice';
import { SearchInput } from '@/components/ui/search-input';

/** Longer lists get a search box. */
const FITS_AT_A_GLANCE = 8;

interface ProjectChoiceProps {
  projects: readonly Project[];
  allProjects: boolean;
  projectIds: readonly number[];
  error: string | undefined;
  onAllChange: (allProjects: boolean) => void;
  onChange: (projectIds: number[]) => void;
}

/** What an agent can reach. The narrow choice comes first. */
export function ProjectChoice(props: ProjectChoiceProps) {
  const { projects, allProjects, projectIds, error, onAllChange, onChange } = props;
  const name = useId();
  return (
    <RadioGroup legend="What it can reach">
      <Radio
        name={name}
        label="Only the projects that I choose"
        hint={projects.length === 0 && 'You are not in a project yet.'}
        disabled={projects.length === 0}
        checked={!allProjects}
        onChange={() => onAllChange(false)}
      />
      {!allProjects && (
        <ProjectList
          projects={projects}
          projectIds={projectIds}
          error={error}
          onChange={onChange}
        />
      )}
      <Radio
        name={name}
        label="All my projects, also later ones"
        hint="Everything that you can see now, and every project or flow that you get access to while the token works."
        checked={allProjects}
        onChange={() => onAllChange(true)}
      />
    </RadioGroup>
  );
}

type ProjectListProps = Pick<ProjectChoiceProps, 'projects' | 'projectIds' | 'error' | 'onChange'>;

function ProjectList({ projects, projectIds, error, onChange }: ProjectListProps) {
  const [search, setSearch] = useState('');
  const errorId = useId();
  const wanted = search.trim().toLowerCase();
  const shown = projects.filter((it) => it.name.toLowerCase().includes(wanted));
  return (
    <div className="ml-6 flex flex-col gap-2">
      {projects.length > FITS_AT_A_GLANCE && (
        <SearchInput
          label="Search projects"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <div
        role="group"
        aria-label="Projects"
        aria-describedby={error && errorId}
        className="flex max-h-44 flex-col gap-1.5 overflow-y-auto rounded-md bg-hover px-3 py-2"
      >
        {shown.map(({ id, name }) => (
          <Checkbox
            key={id}
            label={<span className="break-words">{name}</span>}
            checked={projectIds.includes(id)}
            onChange={(event) =>
              onChange(
                event.target.checked ? [...projectIds, id] : projectIds.filter((it) => it !== id),
              )
            }
          />
        ))}
        {shown.length === 0 && (
          <p role="status" className="text-muted">
            Nothing found
          </p>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
