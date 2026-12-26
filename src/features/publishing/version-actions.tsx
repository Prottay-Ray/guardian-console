import { Link, useNavigate } from '@tanstack/react-router';
import { Download, Ellipsis, GitCompare, Pencil, Rocket, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { hasAccess } from '@/api/access';
import { failureText } from '@/api/errors';
import type { Flow, FlowVersion } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem } from '@/components/ui/menu';
import { textLink } from '@/components/ui/text-link';
import { useOpenEditor } from '@/features/flows';
import { DeleteDraftDialog } from './delete-draft-dialog';
import { DownloadDialog } from './download-dialog';
import { PublishDialog } from './publish-dialog';

/** What to compare a version with: the newest other one that runs somewhere, or the one before. */
export function compareSearch(version: FlowVersion, versions: readonly FlowVersion[], flow: Flow) {
  const running = new Set(flow.settings.filter((it) => it.enabled).map((it) => it.versionId));
  const other =
    versions.find((it) => running.has(it.id) && it.id !== version.id) ??
    versions.find((it) => it.version < version.version);
  return { from: other?.id, to: version.id };
}

type VersionProps = Pick<VersionActionsProps, 'flow' | 'version' | 'versions'>;

/** Without a menu, for a list in which people look for a difference. */
export function CompareLink({ flow, version, versions }: VersionProps) {
  const search = compareSearch(version, versions, flow);
  return search.from === undefined ? null : (
    <Link
      to="/flows/$flowId/compare"
      params={{ flowId: flow.id }}
      search={search}
      aria-label={`Compare version ${version.version}`}
      className={textLink()}
    >
      Compare
    </Link>
  );
}

interface VersionActionsProps {
  flow: Flow;
  version: FlowVersion;
  /** Newest first. */
  versions: readonly FlowVersion[];
  /** Whether a `CompareLink` is beside the menu already. */
  hasCompareLink?: boolean;
}

export function VersionActions(props: VersionActionsProps) {
  const { flow, version, versions, hasCompareLink = false } = props;
  const canEdit = hasAccess(flow, 'EDITOR') && flow.status === 'ACTIVE';
  const navigate = useNavigate();
  const openEditor = useOpenEditor({ onError: (error) => toast.error(failureText(error)) });
  const [open, setOpen] = useState<'delete' | 'download' | 'publish' | null>(null);
  const isDraft = version.status === 'DRAFT';
  const isFinalized = version.status === 'FINALIZED';
  const search = compareSearch(version, versions, flow);
  const canCompare = !hasCompareLink && search.from !== undefined;
  if (!canCompare && !canEdit && !isFinalized) {
    return null;
  }
  return (
    <>
      <Menu
        trigger={
          <Button
            variant="ghost"
            size="icon"
            pending={openEditor.isPending}
            aria-label={`Actions for version ${version.version}`}
          >
            <Ellipsis aria-hidden />
          </Button>
        }
      >
        {canEdit && isFinalized && (
          <MenuItem onSelect={() => setOpen('publish')}>
            <Rocket aria-hidden /> Publish version {version.version}
          </MenuItem>
        )}
        {canEdit && (
          <MenuItem
            onSelect={() => openEditor.mutate({ flowId: flow.id, baseVersionId: version.id })}
          >
            <Pencil aria-hidden />
            {isDraft ? 'Edit' : 'New version from this one'}
          </MenuItem>
        )}
        {canCompare && (
          <MenuItem
            onSelect={() =>
              void navigate({ to: '/flows/$flowId/compare', params: { flowId: flow.id }, search })
            }
          >
            <GitCompare aria-hidden /> Compare
          </MenuItem>
        )}
        {isFinalized && (
          <MenuItem onSelect={() => setOpen('download')}>
            <Download aria-hidden /> Export as a file
          </MenuItem>
        )}
        {canEdit && isDraft && (
          <MenuItem destructive onSelect={() => setOpen('delete')}>
            <Trash2 aria-hidden /> Delete draft
          </MenuItem>
        )}
      </Menu>
      {open === 'delete' && (
        <DeleteDraftDialog
          version={version}
          isOnlyVersion={versions.length === 1}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'download' && (
        <DownloadDialog flow={flow} version={version} onClose={() => setOpen(null)} />
      )}
      {open === 'publish' && (
        <PublishDialog
          flow={flow}
          versions={versions}
          start={{ versionId: version.id }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
