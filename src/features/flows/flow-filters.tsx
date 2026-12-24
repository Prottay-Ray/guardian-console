import { useQuery } from '@tanstack/react-query';
import type { FlowVersionStatus } from '@/api/types';
import { SearchInput } from '@/components/ui/search-input';
import { Segmented } from '@/components/ui/segmented';
import { Select, type SelectOption } from '@/components/ui/select';
import { servicesQuery } from '@/features/services';
import { MAX_NAME_FILTER, type FlowsSearch } from './flows-search';

const PUBLISHED: SelectOption<boolean | undefined>[] = [
  { value: undefined, label: 'Live or not' },
  { value: true, label: 'Live' },
  { value: false, label: 'Not published' },
];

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
      <Segmented
        label="Status"
        value={search.status ?? 'ALL'}
        options={[
          { value: 'ALL', label: 'All' },
          { value: 'ACTIVE', label: 'Active' },
          { value: 'INACTIVE', label: 'Inactive' },
        ]}
        onChange={(status) => onChange({ status: status === 'ALL' ? undefined : status })}
      />
      <Select
        aria-label="Live version"
        className="grow sm:w-36 sm:grow-0"
        value={search.published}
        options={PUBLISHED}
        onChange={(published) => onChange({ published })}
      />
      <Select
        aria-label="Newest version"
        className="w-full sm:w-44"
        value={search.newest}
        options={NEWEST}
        onChange={(newest) => onChange({ newest })}
      />
      <ServiceFilter value={search.service} onChange={(service) => onChange({ service })} />
    </div>
  );
}

interface ServiceFilterProps {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}

function ServiceFilter({ value, onChange }: ServiceFilterProps) {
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
      className="w-full sm:w-52"
      value={value}
      options={options}
      // The address can name a service that is not known, or not yet.
      placeholder={services.isPending ? 'Loading…' : 'Unknown service'}
      onChange={onChange}
    />
  );
}
