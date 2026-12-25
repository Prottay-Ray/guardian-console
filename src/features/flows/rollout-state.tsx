import { useQuery } from '@tanstack/react-query';
import { CircleCheck, Hourglass, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { FlowSetting, ServiceRollout } from '@/api/types';
import { usePolling } from '@/lib/use-polling';
import { rolloutQuery } from './queries';

const WHILE_ARRIVING_MS = 5000;
const AFTERWARDS_MS = 30_000;

const hasArrived = ({ connectedInstances, updatedInstances }: ServiceRollout) =>
  updatedInstances >= connectedInstances;

interface RolloutStateProps {
  flowId: number;
  setting: FlowSetting;
}

/** Whether the running services already have a setting, also one that was just switched off. */
export function RolloutState({ flowId, setting }: RolloutStateProps) {
  const whileArriving = usePolling(WHILE_ARRIVING_MS);
  const rollout = useQuery({
    ...rolloutQuery(flowId, setting.environmentId),
    refetchInterval: ({ state }) =>
      state.data?.every(hasArrived) ? whileArriving && AFTERWARDS_MS : whileArriving,
  });
  const services = rollout.data?.filter((it) => it.settingId === setting.id) ?? [];
  const connected = services.filter((it) => it.connectedInstances > 0);
  const missing = services.filter((it) => it.connectedInstances === 0);
  const late = connected.filter((it) => !hasArrived(it));
  const total = sum(connected.map((it) => it.connectedInstances));
  const updated = sum(connected.map((it) => it.updatedInstances));
  return (
    <>
      {late.length > 0 && (
        <Line icon={<Hourglass className="text-warning" aria-hidden />}>
          Received by {updated} of {total} connected instances. Waiting for {names(late)}.
        </Line>
      )}
      {late.length === 0 && total > 0 && (
        <Line icon={<CircleCheck className="text-success" aria-hidden />}>
          {total === 1
            ? 'Received by the connected instance'
            : `Received by all ${total} connected instances`}
        </Line>
      )}
      {/* Nothing has to arrive where the flow is off. */}
      {setting.enabled && missing.length > 0 && (
        <Line icon={<TriangleAlert className="text-warning" aria-hidden />}>
          No connected instance of {names(missing)} uses this
        </Line>
      )}
    </>
  );
}

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="mt-0.5 flex items-start gap-1.5 text-xs break-words text-muted [&_svg]:mt-px [&_svg]:size-3.5 [&_svg]:shrink-0">
      {icon}
      <span className="min-w-0">{children}</span>
    </p>
  );
}

const names = (services: readonly ServiceRollout[]) =>
  services.map((it) => it.serviceName).join(', ');

const sum = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0);
