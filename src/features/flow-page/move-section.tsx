import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { hasAccess } from '@/api/access';
import { flowsApi } from '@/api/endpoints';
import { ApiError, failureText, hasCode } from '@/api/errors';
import type { Flow, Project } from '@/api/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SettingsSection } from '@/components/ui/page';
import { Select } from '@/components/ui/select';
import { textLink } from '@/components/ui/text-link';
import { refreshFlows } from '@/features/flows';
import { projectsQuery } from '@/features/projects';

/** Moving needs a manager of both projects, because it changes who has access. */
export function MoveSection({ flow }: { flow: Flow }) {
  const [targetId, setTargetId] = useState<number | null>(null);
  const [isConfirming, setConfirming] = useState(false);
  const managed = (useQuery(projectsQuery).data ?? []).filter((it) => hasAccess(it, 'MANAGER'));
  const others = managed.filter((it) => it.id !== flow.project.id);
  const target = others.find((it) => it.id === targetId);
  const canMove = managed.length > others.length && others.length > 0;
  return (
    <SettingsSection
      title="Move to another project"
      hint="The people of the other project get access, and those of this one lose it."
    >
      {canMove ? (
        <div className="flex max-w-lg gap-2">
          <Select
            aria-label="Other project"
            value={targetId}
            options={others.map(({ id, name }) => ({ value: id, label: name }))}
            placeholder="Choose a project"
            onChange={setTargetId}
          />
          <Button disabled={!target} onClick={() => setConfirming(true)}>
            Move
          </Button>
        </div>
      ) : (
        <p className="text-muted">This needs a manager of both projects.</p>
      )}
      {isConfirming && target && (
        <MoveDialog flow={flow} target={target} onClose={() => setConfirming(false)} />
      )}
    </SettingsSection>
  );
}

interface MoveDialogProps {
  flow: Flow;
  target: Project;
  onClose: () => void;
}

function MoveDialog({ flow, target, onClose }: MoveDialogProps) {
  const queryClient = useQueryClient();
  const move = useMutation({
    mutationFn: () => flowsApi.update(flow.id, { projectId: target.id }),
    onSuccess: async () => {
      await refreshFlows(queryClient);
      onClose();
      toast.success(`${flow.name} is in ${target.name} now`);
    },
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={`Move to ${target.name}?`}
      confirmLabel="Move"
      pending={move.isPending}
      error={
        hasCode(move.error, 'SERVICE_NOT_IN_PROJECT') && move.error instanceof ApiError ? (
          <>
            {target.name} does not have these services of the flow: {move.error.services.join(', ')}
            .{' '}
            <Link
              to="/projects/$projectId"
              params={{ projectId: target.id }}
              search={{ tab: 'services' }}
              className={textLink()}
            >
              Assign them first
            </Link>
          </>
        ) : (
          failureText(move.error)
        )
      }
      onConfirm={() => move.mutate()}
    >
      <p>
        Everyone in {target.name} gets access to {flow.name}. People who only have access through{' '}
        {flow.project.name} lose it. Where the flow runs does not change.
      </p>
    </ConfirmDialog>
  );
}
