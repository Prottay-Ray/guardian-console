import type { Service } from '@/api/types';
import { MONITORED_FLOWS_PROPERTY, MONITORED_FLOWS_VARIABLE } from '@/features/flows';
import { plural } from '@/lib/format';
import type { UsageRow } from './usage';

interface UsageSummaryProps {
  service: Service;
  rows: readonly UsageRow[];
}

/** How many flows can block requests to a service, and what its team can do alone. */
export function UsageSummary({ service, rows }: UsageSummaryProps) {
  const blocking = rows.filter((it) => it.canBlock).length;
  const monitored = rows.filter((it) => it.isEnforced && !it.canBlock).length;
  const monitoredText =
    monitored > 0 &&
    ` ${monitored === 1 ? '1 flow is' : `${monitored} flows are`} in Enforce, but this service only monitors ${
      monitored === 1 ? 'it' : 'them'
    }.`;
  if (blocking === 0) {
    return (
      <p className="text-muted">
        {monitoredText
          ? 'No flow blocks requests to this service.'
          : `${
              rows.length === 1
                ? 'The flow is not in Enforce'
                : `None of ${rows.length} flows is in Enforce`
            }, so no request to this service is blocked.`}
        {monitoredText}
      </p>
    );
  }
  return (
    <div className="max-w-2xl min-w-0">
      <p>
        <span className="font-medium">
          {blocking === rows.length
            ? plural(blocking, 'flow')
            : `${blocking} of ${plural(rows.length, 'flow')}`}
        </span>{' '}
        can block requests to this service, because {blocking === 1 ? 'it is' : 'they are'} in
        Enforce.
        {monitoredText}
      </p>
      <p className="mt-1 text-muted">
        In an emergency, whoever runs {service.name} can stop that without asking anybody: put the
        ID of the flow into <code className="break-words">{MONITORED_FLOWS_PROPERTY}</code> in its
        configuration, or into the environment variable{' '}
        <code className="break-words">{MONITORED_FLOWS_VARIABLE}</code>, and restart it. Other
        services still enforce the flow. To switch Guardian off completely in this service, set{' '}
        <code className="break-words">guardian.enabled=false</code> and restart it. Then it checks
        no flow at all.
      </p>
    </div>
  );
}
