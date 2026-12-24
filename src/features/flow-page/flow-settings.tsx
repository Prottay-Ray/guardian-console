import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { toast } from 'sonner';
import { hasAccess } from '@/api/access';
import { flowsApi, type FlowChanges } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { Flow } from '@/api/types';
import { DetailsForm } from '@/components/details-form';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Notice } from '@/components/ui/notice';
import { SettingsSection } from '@/components/ui/page';
import { textLink } from '@/components/ui/text-link';
import { environmentsQuery } from '@/features/environments';
import { environmentsRunning, refreshFlows } from '@/features/flows';
import { MoveSection } from './move-section';

export function FlowSettings({ flow }: { flow: Flow }) {
  const queryClient = useQueryClient();
  const isActive = flow.status === 'ACTIVE';
  const canEdit = hasAccess(flow, 'EDITOR');
  const canManage = hasAccess(flow, 'MANAGER');
  return (
    <div className="flex flex-col gap-5">
      {!canEdit && <Notice>You can view this flow. You need Editor access to change it.</Notice>}
      <SettingsSection title="Details" hint="People see these in the list of flows.">
        <DetailsForm
          value={flow}
          isReadOnly={!canEdit || !isActive}
          save={async (changes) => {
            await flowsApi.update(flow.id, changes);
            await refreshFlows(queryClient);
          }}
          savedText="Flow saved"
        />
      </SettingsSection>
      {canManage && isActive && <MoveSection flow={flow} />}
      {canManage && (isActive ? <ArchiveSection flow={flow} /> : <RestoreSection flow={flow} />)}
    </div>
  );
}

function useFlowChange(flow: Flow, doneText: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: FlowChanges) => flowsApi.update(flow.id, changes),
    onSuccess: async () => {
      await refreshFlows(queryClient);
      toast.success(doneText);
    },
  });
}

function ArchiveSection({ flow }: { flow: Flow }) {
  const [isConfirming, setConfirming] = useState(false);
  const environments = useQuery(environmentsQuery).data ?? [];
  const running = environmentsRunning(flow, environments).map((it) => it.name);
  const archive = useFlowChange(flow, 'Flow archived');
  return (
    <SettingsSection
      title="Archive this flow"
      hint="An archived flow can only be read. You can restore it at any time."
    >
      {running.length > 0 ? (
        <p>
          The flow still runs in {running.join(', ')}.{' '}
          <Link
            to="/flows/$flowId"
            params={{ flowId: flow.id }}
            search={{ tab: 'environments' }}
            className={textLink()}
          >
            Switch it off everywhere
          </Link>{' '}
          before you archive it.
        </p>
      ) : (
        <Button onClick={() => setConfirming(true)}>Archive</Button>
      )}
      <ConfirmDialog
        open={isConfirming}
        onOpenChange={(open) => {
          archive.reset();
          setConfirming(open);
        }}
        title={`Archive ${flow.name}?`}
        confirmLabel="Archive"
        pending={archive.isPending}
        error={failureText(archive.error)}
        onConfirm={() => archive.mutate({ status: 'ARCHIVED' })}
      >
        <p>
          Nobody can edit or publish it until you restore it. Its versions, history and people stay.
        </p>
      </ConfirmDialog>
    </SettingsSection>
  );
}

function RestoreSection({ flow }: { flow: Flow }) {
  const restore = useFlowChange(flow, 'Flow restored');
  const failure = failureText(restore.error);
  return (
    <SettingsSection
      title="Restore this flow"
      hint="It can be edited and published again. It stays off until someone switches it on."
    >
      {failure && (
        <Notice tone="danger" className="mb-3">
          {failure}
        </Notice>
      )}
      <Button pending={restore.isPending} onClick={() => restore.mutate({ status: 'ACTIVE' })}>
        Restore
      </Button>
    </SettingsSection>
  );
}
