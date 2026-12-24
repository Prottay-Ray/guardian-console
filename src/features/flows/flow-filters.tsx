import { useQuery } from '@tanstack/react-query';
import type { FlowVersionStatus } from '@/api/types';
import { SearchInput } from '@/components/ui/search-input';
import { Segmented } from '@/components/ui/segmented';
import { Select, type SelectOption } from '@/components/ui/select';
import { environmentsQuery } from '@/features/environments';
import { projectsQuery } from '@/features/projects';
import { servicesQuery } from '@/features/services';
import { MAX_NAME_FILTER, SHARED, type FlowsSearch } from './flows-search';

const NEWEST: SelectOption<FlowVersionStatus | undefined>[] = [
  { value: undefined, label: 'Any newest version' },
  { value: 'DRAFT', label: 'Newest is a draft' },
  { value: 'FINALIZED', label: 'Newest is finalized' },
];

interface FlowFiltersProps {
  search: FlowsSearch;
  onChange: (changes: FlowsSearch) => void;
}

export function FlowFilters({ search, onChange }: FlowFiltersProps) {
  return (
    <div className="flex flex-wrap gap-3">
      <SearchInput
        label="Filter by name"
        className="w-full sm:w-56"
        maxLength={MAX_NAME_FILTER}
        value={search.q ?? ''}
        onChange={(event) => onChange({ q: event.target.value || undefined })}
      />
      <ProjectFilter value={search.project} onChange={(project) => onChange({ project })} />
      <RunningFilter search={search} onChange={onChange} />
      <ServiceFilter value={search.service} onChange={(service) => onChange({ service })} />
      <Select
        aria-label="Newest version"
        className="w-full sm:w-44"
        value={search.newest}
        options={NEWEST}
        onChange={(newest) => onChange({ newest })}
      />
      <Segmented
        label="Status"
        value={search.status ?? 'ALL'}
        options={[
          { value: 'ALL', label: 'All' },
          { value: 'ACTIVE', label: 'Active' },
          { value: 'ARCHIVED', label: 'Archived' },
        ]}
        onChange={(status) => onChange({ status: status === 'ALL' ? undefined : status })}
      />
    </div>
  );
}

interface FilterProps<T> {
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}

function ProjectFilter({ value, onChange }: FilterProps<number | typeof SHARED>) {
  const projects = useQuery(projectsQuery);
  const options: SelectOption<number | typeof SHARED | undefined>[] = [
    { value: undefined, label: 'All projects' },
    ...(projects.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
    { value: SHARED, label: 'Shared with me' },
  ];
  return (
    <Select
      aria-label="Project"
      className="w-full sm:w-44"
      value={value}
      options={options}
      // The address can name a project that is not known, or not yet.
      placeholder={projects.isPending ? 'Loading…' : 'Unknown project'}
      onChange={onChange}
    />
  );
}

/** One question with one answer, although the server takes the state and the place separately. */
function RunningFilter({ search, onChange }: FlowFiltersProps) {
  const environments = useQuery(environmentsQuery);
  const answers = [
    { value: 'any', label: 'Running or not', running: undefined, environment: undefined },
    { value: 'true', label: 'Running', running: true, environment: undefined },
    { value: 'false', label: 'Not running', running: false, environment: undefined },
    ...[true, false].flatMap((running) =>
      (environments.data ?? []).map(({ id, name }) => ({
        value: `${running} ${id}`,
        label: `${running ? 'Running' : 'Not running'} in ${name}`,
        running,
        environment: id,
      })),
    ),
  ];
  const { running, environment } = search;
  return (
    <Select
      aria-label="Where it runs"
      className="w-full sm:w-52"
      value={
        answers.find((it) => it.running === running && it.environment === environment)?.value ?? ''
      }
      options={answers}
      placeholder={environments.isPending ? 'Loading…' : 'Unknown environment'}
      onChange={(value) => {
        const answer = answers.find((it) => it.value === value);
        onChange({ running: answer?.running, environment: answer?.environment });
      }}
    />
  );
}

function ServiceFilter({ value, onChange }: FilterProps<number>) {
  const services = useQuery(servicesQuery);
  const options: SelectOption<number | undefined>[] = [
    { value: undefined, label: 'All services' },
    ...(services.data ?? []).map((service) => ({
      value: service.id,
      label: service.name,
      note: service.status === 'INACTIVE' ? 'inactive' : undefined,
    })),
  ];
  return (
    <Select
      aria-label="Service"
      className="w-full sm:w-44"
      value={value}
      options={options}
      placeholder={services.isPending ? 'Loading…' : 'Unknown service'}
      onChange={onChange}
    />
  );
}
