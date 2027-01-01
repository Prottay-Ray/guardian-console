import { Link } from '@tanstack/react-router';
import type { StillDelivered } from '@/api/errors';
import { DateTime } from '@/components/ui/date-time';
import { cn } from '@/lib/cn';
import { textLink } from './ui/text-link';

/** Whose runs would fail without a service, and until when waiting avoids that. */
export function StillDeliveredList({
  versions,
  versionCount,
  serviceName,
}: StillDelivered & { serviceName: string }) {
  const more = versionCount - versions.length;
  return (
    <>
      <p>
        Runs of earlier versions still need {serviceName}. Without it, their requests fail at its
        stages. Wait until these runs have ended, or do it anyway.
      </p>
      {/* The height cuts a row in half, which shows that there is more to scroll to. */}
      <div className="mt-2 max-h-43 overflow-y-auto">
        <ul className="list-disc pl-5">
          {versions.map((it) => (
            <li key={`${it.flowId} ${it.version} ${it.environmentId}`}>
              <Link
                to="/flows/$flowId"
                params={{ flowId: it.flowId }}
                className={cn(textLink(), 'break-words')}
              >
                {it.flowName}
              </Link>{' '}
              v{it.version} in {it.environmentName}, until <DateTime at={it.deliveredUntil} />
            </li>
          ))}
        </ul>
        {more > 0 && <p>and {more} more</p>}
      </div>
    </>
  );
}
