import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { TimeZone } from '@/components/ui/date-time';
import { Input } from '@/components/ui/field';
import { Select, type SelectOption } from '@/components/ui/select';
import { environmentsQuery } from '@/features/environments';
import { PersonFilter } from '@/features/users';
import { cn } from '@/lib/cn';
import { useNow } from '@/lib/use-now';
import {
  ACTIVITIES,
  ACTIVITY_NAMES,
  OBJECT_NAMES,
  type Activity,
  type AuditSearch,
} from './audit-search';
import { ObjectFilter } from './object-filter';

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
  const zoneId = useId();
  const now = useNow();
  const { person, activity, environment, from, to } = search;
  const day = from ?? to;
  const objects = OBJECT_NAMES.map((name) => search[name]);
  const count = [person, activity, environment, from, to, ...objects].filter(
    (it) => it !== undefined,
  ).length;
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
        <ObjectFilter search={search} onChange={onChange} />
        <EnvironmentFilter
          value={environment}
          onChange={(next) => onChange({ environment: next })}
        />
        {/* They belong together, so they also move to the next line together. */}
        <div className="flex flex-wrap items-center gap-3 max-sm:w-full">
          <DayFilter
            label="From"
            value={from}
            max={to}
            describedBy={zoneId}
            onChange={(next) => onChange({ from: next })}
          />
          <DayFilter
            label="To"
            value={to}
            min={from}
            describedBy={zoneId}
            onChange={(next) => onChange({ to: next })}
          />
          <p id={zoneId} className="text-xs text-muted">
            Days in your time zone,{' '}
            <TimeZone at={new Date(day ? `${day}T00:00:00` : now).toISOString()} />
          </p>
        </div>
      </div>
    </div>
  );
}

interface FilterProps<T> {
  value: T | undefined;
  onChange: (value: T | undefined) => void;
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
  /** The ID of the text that says which time zone counts. */
  describedBy: string;
}

function DayFilter({ label, value, onChange, min, max, describedBy }: DayFilterProps) {
  return (
    <label className="flex items-center gap-2 max-sm:w-full">
      <span className="text-muted max-sm:w-10">{label}</span>
      <Input
        type="date"
        className="w-36 max-sm:flex-1"
        value={value ?? ''}
        min={min}
        max={max}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value || undefined)}
      />
    </label>
  );
}
