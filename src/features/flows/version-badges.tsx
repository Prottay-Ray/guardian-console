import type { Flow, FlowVersion } from '@/api/types';
import { Badge } from '@/components/ui/badge';

export function VersionBadges({ flow, version }: { flow: Flow; version: FlowVersion }) {
  const isLive = version.id === flow.publishedVersionId;
  return (
    <span className="inline-flex gap-1.5">
      {isLive && <Badge tone="success">Live</Badge>}
      {version.status === 'DRAFT' ? (
        <Badge tone="warning">Draft</Badge>
      ) : (
        !isLive && <Badge>Finalized</Badge>
      )}
    </span>
  );
}
