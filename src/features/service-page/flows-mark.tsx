import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { environmentsQuery } from '@/features/environments';
import { usageQuery } from '@/features/services';
import { plural } from '@/lib/format';
import { usageRows } from './usage';
import { useFailingFlows } from './use-failing-flows';

/** Says on the tab what somebody must not miss: what does not work, or else what can block requests. */
export function FlowsMark({ serviceId }: { serviceId: number }) {
  const usage = useQuery(usageQuery(serviceId)).data ?? [];
  const environments = useQuery(environmentsQuery).data ?? [];
  const failing = useFailingFlows(serviceId);
  if (failing > 0) {
    return <Badge tone="danger">{plural(failing, 'problem')}</Badge>;
  }
  const blocking = usageRows(usage, environments).filter((it) => it.canBlock).length;
  return blocking > 0 && <Badge>{blocking} can block</Badge>;
}
