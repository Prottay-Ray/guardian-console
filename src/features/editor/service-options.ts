import type { Service } from '@/api/types';
import type { SelectOption } from '@/components/ui/select';

/** Active services, and the one a stage already has even when it is not active any more. */
export function serviceOptions(
  services: readonly Service[],
  current: number | null,
): SelectOption<number | null>[] {
  return services
    .filter((service) => service.status === 'ACTIVE' || service.id === current)
    .map((service) => ({
      value: service.id,
      label: service.name,
      note: service.status === 'INACTIVE' ? 'inactive' : undefined,
    }));
}
