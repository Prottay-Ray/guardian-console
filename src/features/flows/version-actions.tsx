import { useNavigate } from '@tanstack/react-router';
import { Ellipsis, GitCompare, Pencil, Radio, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { failureText } from '@/api/errors';
import type { Flow, FlowVersion } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Menu, MenuItem } from '@/components/ui/menu';
import { useHasRole } from '@/features/auth';
import { DeleteDraftDialog } from './delete-draft-dialog';
import { useOpenEditor } from './use-open-editor';

export function publishLabel(version: FlowVersion, live: FlowVersion | undefined): string {
  return live && live.version > version.version
    ? `Go back to version ${version.version}`
    : `Publish version ${version.version}`;
}

/** What is live, if it exists, against this version. Publishing starts from this comparison. */
export function compareSearch(version: FlowVersion, versions: readonly FlowVersion[], flow: Flow) {
  const live = versions.find((it) => it.id === flow.publishedVersionId);
  const other =
    live && live.id !== version.id ? live : versions.find((it) => it.version < version.version);
  return { from: other?.id, to: version.id };
}

interface VersionActionsProps {
  flow: Flow;
  version: FlowVersion;
  versions: readonly FlowVersion[];
}

export function VersionActions({ flow, version, versions }: VersionActionsProps) {
  const canEdit = useHasRole('EDITOR');
  const navigate = useNavigate();
  const openEditor = useOpenEditor({ onError: (error) => toast.error(failureText(error)) });
  const [isDeleting, setDeleting] = useState(false);
  const isLive = version.id === flow.publishedVersionId;
  const isDraft = version.status === 'DRAFT';
  const live = versions.find((it) => it.id === flow.publishedVersionId);
  const search = compareSearch(version, versions, flow);
  const canCompare = search.from !== undefined;
  const canPublish = canEdit && !isDraft && !isLive && flow.status === 'ACTIVE';
  if (!canCompare && !canEdit) {
    return null;
  }
  const compare = (to: { from?: number; to?: number }) =>
    void navigate({ to: '/flows/$flowId/compare', params: { flowId: flow.id }, search: to });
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
        {canPublish && (
          <MenuItem onSelect={() => compare(live ? search : { to: version.id })}>
            <Radio aria-hidden /> {publishLabel(version, live)}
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
          <MenuItem onSelect={() => compare(search)}>
            <GitCompare aria-hidden /> Compare
          </MenuItem>
        )}
        {canEdit && isDraft && (
          <MenuItem destructive onSelect={() => setDeleting(true)}>
            <Trash2 aria-hidden /> Delete draft
          </MenuItem>
        )}
      </Menu>
      {isDeleting && (
        <DeleteDraftDialog
          version={version}
          isOnlyVersion={versions.length === 1}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  );
}
