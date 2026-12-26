import { useQuery } from '@tanstack/react-query';
import { Select, type SelectOption } from '@/components/ui/select';
import { allFlowsQuery } from '@/features/flows';
import { projectsQuery } from '@/features/projects';
import { servicesQuery } from '@/features/services';
import { OBJECT_NAMES, type AuditObjectName, type AuditSearch } from './audit-search';

const NO_OBJECT = { flow: undefined, service: undefined, project: undefined };
const TYPE_NAMES: Record<AuditObjectName, string> = {
  flow: 'Flow',
  service: 'Service',
  project: 'Project',
};
const NOTES: Record<AuditObjectName, string> = {
  flow: 'flow',
  service: 'service',
  project: 'project, without its flows',
};

/** An object as one value, because the list compares values. */
type ObjectKey = `${AuditObjectName}-${number}`;

interface ObjectFilterProps {
  search: AuditSearch;
  onChange: (changes: AuditSearch) => void;
}

/** Limits the list to one flow, service or project. Only administrators are here, who see all. */
export function ObjectFilter({ search, onChange }: ObjectFilterProps) {
  const flows = useQuery(allFlowsQuery);
  const services = useQuery(servicesQuery);
  const projects = useQuery(projectsQuery);
  const optionsOf = (type: AuditObjectName, items: readonly { id: number; name: string }[] = []) =>
    items.map(({ id, name }) => ({
      value: `${type}-${id}` satisfies ObjectKey,
      label: name,
      note: NOTES[type],
      change: { ...NO_OBJECT, [type]: id },
    }));
  const objects = [
    ...optionsOf('flow', flows.data),
    ...optionsOf('service', services.data),
    ...optionsOf('project', projects.data),
  ];
  const options: SelectOption<ObjectKey | undefined>[] = [
    { value: undefined, label: 'About anything' },
    ...objects,
  ];
  const type = OBJECT_NAMES.find((it) => search[it] !== undefined);
  const id = type && search[type];
  const isPending = flows.isPending || services.isPending || projects.isPending;
  return (
    <Select
      aria-label="About"
      className="w-full sm:w-52"
      value={type && id !== undefined ? (`${type}-${id}` as const) : undefined}
      options={options}
      // Entries stay longer than what they are about.
      placeholder={isPending || !type ? 'Loading…' : `${TYPE_NAMES[type]} ${id}, deleted`}
      onChange={(key) => onChange(objects.find((it) => it.value === key)?.change ?? NO_OBJECT)}
    />
  );
}
