import { Link } from '@tanstack/react-router';
import type { Flow, FlowVersion } from '@/api/types';
import { Panel } from '@/components/ui/page';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useActorName } from '@/features/auth';
import { VersionActions, VersionBadges } from '@/features/publishing';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';

export function VersionTable({ flow, versions }: { flow: Flow; versions: FlowVersion[] }) {
  const actorName = useActorName();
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
            </Td>
            <Td label="Last change" className="whitespace-nowrap">
              {formatDateTime(version.modifiedAt)}
              <div className="text-xs text-muted">
                {actorName(version.modifiedBy, version.modifiedByName)}
              </div>
            </Td>
            <Td className="py-1.5 text-right">
              <VersionActions flow={flow} version={version} versions={versions} />
            </Td>
          </Tr>
        ))}
      </Table>
    </Panel>
  );
}
