import { Link } from '@tanstack/react-router';
import type { Flow, FlowVersion } from '@/api/types';
import { textLink } from '@/components/ui/text-link';
import { useActorName } from '@/features/auth';
import { VersionBadges } from '@/features/publishing';
import { formatDateTime } from '@/lib/format';

const SHOWN_VERSIONS = 3;

interface WhatComesNextProps {
  flow: Flow;
  /** Newest first. */
  versions: readonly FlowVersion[];
  shown: FlowVersion;
}

/** The versions after the one that is shown, which people will meet once they are published. */
export function WhatComesNext({ flow, versions, shown }: WhatComesNextProps) {
  const actorName = useActorName();
  const newer = versions.filter((it) => it.version > shown.version);
  const newest = newer[0];
  return (
    <section aria-label="What comes next">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base">What comes next</h2>
        {newest && (
          <Link
            to="/flows/$flowId/compare"
            params={{ flowId: flow.id }}
            search={{ from: shown.id, to: newest.id }}
            className={textLink()}
          >
            Compare with version {newest.version}
          </Link>
        )}
      </div>
      {!newest && (
        <p className="mt-2 text-muted">
          {shown.status === 'DRAFT'
            ? 'This draft can change until it is finalized. Then it can be published.'
            : `Nothing is prepared. Version ${shown.version} is the newest.`}
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-2.5">
        {newer.slice(0, SHOWN_VERSIONS).map((version) => (
          <li key={version.id}>
            <Link
              to="/flows/$flowId/versions/$versionId"
              params={{ flowId: flow.id, versionId: version.id }}
              className={textLink({ variant: 'title', className: 'mr-2' })}
            >
              Version {version.version}
            </Link>
            <VersionBadges flow={flow} version={version} />
            <div className="text-xs text-muted">
              {actorName(version.modifiedBy, version.modifiedByName)},{' '}
              {formatDateTime(version.modifiedAt)}
            </div>
          </li>
        ))}
      </ul>
      {newer.length > SHOWN_VERSIONS && (
        <Link
          to="/flows/$flowId"
          params={{ flowId: flow.id }}
          search={{ tab: 'versions' }}
          className={textLink({ className: 'mt-2.5 block w-fit' })}
        >
          {newer.length - SHOWN_VERSIONS} more
        </Link>
      )}
    </section>
  );
}
