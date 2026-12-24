import type { Service } from '@/api/types';
import type { SelectOption } from '@/components/ui/select';

/**
 * Active services of the project, and the one a stage already has even when it is not one of them
 * any more. There are no options until the services are known.
 */
export function serviceOptions(
  services: readonly Service[] | undefined,
  current: number | null,
  names: ReadonlyMap<number, string>,
): SelectOption<number | null>[] {
  if (!services) {
    return [];
  }
  const options: SelectOption<number | null>[] = services
    .filter((service) => service.status === 'ACTIVE' || service.id === current)
    .map((service) => ({
      value: service.id,
      label: service.name,
      note: service.status === 'INACTIVE' ? 'inactive' : undefined,
    }));
  if (current !== null && !services.some((service) => service.id === current)) {
    options.push({
      value: current,
      label: names.get(current) ?? 'Unknown service',
      note: 'not in this project',
    });
  }
  return options;
}
