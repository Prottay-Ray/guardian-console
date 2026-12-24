import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { FlowsInUse } from '@/api/errors';
import { cn } from '@/lib/cn';
import { textLink } from './ui/text-link';

/** Names the flows that stand in the way of a change, so that people know where to go first. */
export function FlowsInUseList({
  flows,
  flowCount,
  children,
}: FlowsInUse & { children: ReactNode }) {
  const more = flowCount - flows.length;
  return (
    <>
      <p>{children}</p>
      {/* The height cuts a row in half, which shows that there is more to scroll to. */}
      <div className="mt-2 max-h-43 overflow-y-auto">
        <ul className="list-disc pl-5">
          {flows.map((flow) => (
            <li key={flow.id}>
              <Link
                to="/flows/$flowId"
                params={{ flowId: flow.id }}
                // Whatever the change was, switching the flow off happens there.
                search={{ tab: 'environments' }}
                className={cn(textLink(), 'break-words')}
              >
                {flow.name}
              </Link>
            </li>
          ))}
        </ul>
        {more > 0 && <p>and {more} more</p>}
      </div>
    </>
  );
}
