import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Select, type SelectOption } from '@/components/ui/select';
import { environmentsQuery } from '@/features/environments';
import { usersQuery } from '@/features/users';
import { cn } from '@/lib/cn';
import { ACTIVITIES, ACTIVITY_NAMES, type Activity, type AuditSearch } from './audit-search';

const ACTIVITY_OPTIONS: SelectOption<Activity | undefined>[] = [
  { value: undefined, label: 'Everything' },
  ...ACTIVITY_NAMES.map((name) => ({ value: name, label: ACTIVITIES[name].label })),
];

interface AuditFiltersProps {
  search: AuditSearch;
  onChange: (changes: AuditSearch) => void;
}

export function AuditFilters({ search, onChange }: AuditFiltersProps) {
  const [isOpen, setOpen] = useState(false);
  const { person, activity, environment, from, to } = search;
  const count = [person, activity, environment, from, to].filter((it) => it !== undefined).length;
  return (
    <div className="flex flex-wrap gap-3">
      {/* On a phone they would push every entry off the screen. */}
      <Button className="sm:hidden" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}>
        {count > 0 ? `Filters (${count})` : 'Filters'}
      </Button>
      <div className={cn('w-full flex-wrap gap-3 sm:contents', isOpen ? 'flex' : 'hidden')}>
        <PersonFilter value={person} onChange={(next) => onChange({ person: next })} />
        <Select
          aria-label="What happened"
          className="w-full sm:w-52"
          value={activity}
          options={ACTIVITY_OPTIONS}
          onChange={(next) => onChange({ activity: next })}
        />
        <EnvironmentFilter
          value={environment}
          onChange={(next) => onChange({ environment: next })}
        />
        <DayFilter
          label="From"
          value={from}
          max={to}
          onChange={(next) => onChange({ from: next })}
        />
        <DayFilter label="To" value={to} min={from} onChange={(next) => onChange({ to: next })} />
      </div>
    </div>
  );
}

interface FilterProps<T> {
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}

function PersonFilter({ value, onChange }: FilterProps<number>) {
  const users = useQuery(usersQuery);
  const options: SelectOption<number | undefined>[] = [
    { value: undefined, label: 'Everybody' },
    ...(users.data ?? []).map(({ id, displayName, status }) => ({
      value: id,
      label: displayName,
      note: status === 'INACTIVE' ? 'inactive' : undefined,
    })),
  ];
  return (
    <Select
      aria-label="Person"
      className="w-full sm:w-48"
      value={value}
      options={options}
      placeholder={users.isPending ? 'Loading…' : 'Unknown user'}
      onChange={onChange}
    />
  );
}

function EnvironmentFilter({ value, onChange }: FilterProps<number>) {
  const environments = useQuery(environmentsQuery);
  const options: SelectOption<number | undefined>[] = [
    { value: undefined, label: 'All environments' },
    ...(environments.data ?? []).map(({ id, name }) => ({ value: id, label: name })),
  ];
  return (
    <Select
      aria-label="Environment"
      className="w-full sm:w-44"
      value={value}
      options={options}
      placeholder={environments.isPending ? 'Loading…' : 'Unknown environment'}
      onChange={onChange}
    />
  );
}

interface DayFilterProps extends FilterProps<string> {
  label: string;
  min?: string | undefined;
  max?: string | undefined;
}

function DayFilter({ label, value, onChange, min, max }: DayFilterProps) {
  return (
    <label className="flex items-center gap-2 max-sm:w-full">
      <span className="text-muted max-sm:w-10">{label}</span>
      <Input
        type="date"
        className="w-36 max-sm:flex-1"
        value={value ?? ''}
        min={min}
        max={max}
        onChange={(event) => onChange(event.target.value || undefined)}
      />
    </label>
  );
}
