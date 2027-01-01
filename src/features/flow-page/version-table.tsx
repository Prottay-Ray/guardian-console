import { Link } from '@tanstack/react-router';
import type { Flow, FlowVersion } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Panel } from '@/components/ui/page';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { ActorName } from '@/features/auth';
import { CompareLink, VersionActions, VersionBadges } from '@/features/publishing';
import { cn } from '@/lib/cn';

export function VersionTable({ flow, versions }: { flow: Flow; versions: FlowVersion[] }) {
  return (
    <Panel>
      <Table
        label="Versions"
        head={
          <>
            <Th>Version</Th>
            <Th>Last change</Th>
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          </>
        }
      >
        {versions.map((version) => (
          <Tr key={version.id}>
            <Td>
              <Link
                to="/flows/$flowId/versions/$versionId"
                params={{ flowId: flow.id, versionId: version.id }}
                className={cn(textLink({ variant: 'title' }), 'mr-2 whitespace-nowrap')}
              >
                Version {version.version}
              </Link>
              <VersionBadges flow={flow} version={version} />
              {/* Whoever has it from a log finds it here with the search of the browser. */}
              {version.randomId && (
                <div className="font-mono text-xs break-all text-muted">{version.randomId}</div>
              )}
            </Td>
            <Td label="Last change">
              <span className="@2xl:whitespace-nowrap">
                <DateTime at={version.modifiedAt} />
              </span>
              <div className="text-xs text-muted">
                <ActorName
                  id={version.modifiedBy}
                  name={version.modifiedByName}
                  agent={version.modifiedByAgent}
                />
              </div>
            </Td>
            <Td className="py-1.5 text-right whitespace-nowrap">
              <CompareLink flow={flow} version={version} versions={versions} />
              <VersionActions flow={flow} version={version} versions={versions} hasCompareLink />
            </Td>
          </Tr>
        ))}
      </Table>
    </Panel>
  );
}
