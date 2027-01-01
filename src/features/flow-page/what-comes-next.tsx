import { Link } from '@tanstack/react-router';
import { Rocket } from 'lucide-react';
import { useState } from 'react';
import type { Environment, Flow, FlowVersion } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { textLink } from '@/components/ui/text-link';
import { ActorName } from '@/features/auth';
import { canPublishTo, PublishDialog, VersionBadges } from '@/features/publishing';

const SHOWN_VERSIONS = 3;

interface WhatComesNextProps {
  flow: Flow;
  /** Newest first. */
  versions: readonly FlowVersion[];
  shown: FlowVersion;
  environments: readonly Environment[];
  /** Whether the version that is shown is on somewhere. */
  runs: boolean;
}

/** The versions after the one that is shown, which people will meet once they are published. */
export function WhatComesNext(props: WhatComesNextProps) {
  const { flow, versions, shown } = props;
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
      {!newest && <NothingNewer {...props} />}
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
              <ActorName
                id={version.modifiedBy}
                name={version.modifiedByName}
                agent={version.modifiedByAgent}
              />
              , <DateTime at={version.modifiedAt} />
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

/** What to do with the version that is shown, when it is the newest one. */
function NothingNewer({ flow, versions, shown, environments, runs }: WhatComesNextProps) {
  const [isPublishing, setPublishing] = useState(false);
  // A newer server may know more than drafts and finalized versions.
  const isFinalized = shown.status === 'FINALIZED';
  if (shown.status === 'DRAFT') {
    return (
      <p className="mt-2 text-muted">
        This draft can change until it is finalized. Then it can be published.
      </p>
    );
  }
  if (runs || flow.status !== 'ACTIVE' || !isFinalized) {
    return (
      <p className="mt-2 text-muted">Nothing is prepared. Version {shown.version} is the newest.</p>
    );
  }
  const canPublish = environments.some((it) => canPublishTo(flow, it));
  return (
    <>
      <p className="mt-2 text-muted">
        Version {shown.version} is finalized, but does not run anywhere.
        {!canPublish && ' An editor or manager of this flow can publish it.'}
      </p>
      {canPublish && (
        <Button className="mt-3" onClick={() => setPublishing(true)}>
          <Rocket aria-hidden /> Choose where it runs
        </Button>
      )}
      {isPublishing && (
        <PublishDialog
          flow={flow}
          versions={versions}
          start={{ versionId: shown.id }}
          onClose={() => setPublishing(false)}
        />
      )}
    </>
  );
}
