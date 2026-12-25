import { useQuery } from '@tanstack/react-query';
import { Select, type SelectOption } from '@/components/ui/select';
import { usersQuery } from './queries';

interface PersonFilterProps {
  value: number | undefined;
  onChange: (person: number | undefined) => void;
}

/** Limits a list to one person. Only administrators can see who there is. */
export function PersonFilter({ value, onChange }: PersonFilterProps) {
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
