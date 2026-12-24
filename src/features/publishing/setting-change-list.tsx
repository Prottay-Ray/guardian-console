import { ArrowRight } from 'lucide-react';
import type { SettingChange } from './publish-plan';

/** The old and the new value of everything that changes. */
export function SettingChangeList({ changes }: { changes: readonly SettingChange[] }) {
  return (
    <dl className="grid grid-cols-[6rem_1fr] gap-y-1.5">
      {changes.map(({ label, from, to }) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="flex min-w-0 flex-wrap items-center gap-x-1.5 break-all">
            {from !== null && (
              <>
                <span className="text-muted">{from}</span>
                <ArrowRight className="size-3.5 shrink-0 text-muted" aria-label="changes to" />
              </>
            )}
            <span className="font-medium">{to}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
