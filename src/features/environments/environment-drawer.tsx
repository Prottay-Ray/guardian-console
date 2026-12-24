import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { environmentsApi } from '@/api/endpoints';
import { ApiError, failureText, hasCode } from '@/api/errors';
import type { Environment } from '@/api/types';
import { DetailsForm } from '@/components/details-form';
import { FlowsInUseList } from '@/components/flows-in-use';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/notice';
import { refreshEnvironments } from './queries';

interface EnvironmentDrawerProps {
  environment: Environment;
  onClose: () => void;
}

export function EnvironmentDrawer({ environment, onClose }: EnvironmentDrawerProps) {
  const queryClient = useQueryClient();
  const isStaging = environment.type === 'STAGING';
  return (
    <Dialog open onOpenChange={onClose} placement="right" title={environment.name}>
      <DetailsForm
        value={environment}
        fixedName={isStaging ? undefined : `${environment.name} always keeps its name.`}
        save={async (changes) => {
          await environmentsApi.update(environment.id, changes);
          await refreshEnvironments(queryClient);
        }}
        savedText="Environment saved"
      />
      {isStaging && (
        <>
          <StatusSection environment={environment} />
          <DeleteSection environment={environment} onDeleted={onClose} />
        </>
      )}
    </Dialog>
  );
}

function StatusSection({ environment }: { environment: Environment }) {
  const queryClient = useQueryClient();
  const isActive = environment.status === 'ACTIVE';
  const change = useMutation({
    mutationFn: () =>
      environmentsApi.update(environment.id, { status: isActive ? 'INACTIVE' : 'ACTIVE' }),
    onSuccess: async () => {
      await refreshEnvironments(queryClient);
      toast.success(`${environment.name} is ${isActive ? 'off' : 'on'}`);
    },
  });
  return (
    <Section title={isActive ? 'Switch off' : 'Switch on'}>
      <p className="mb-2 text-muted">
        {isActive
          ? 'Services can no longer connect to it, and nothing can be published to it.'
          : 'Services can connect to it again, and flows can be published to it.'}
      </p>
      <Failure error={change.error} />
      <Button pending={change.isPending} onClick={() => change.mutate()}>
        {isActive ? 'Switch off' : 'Switch on'}
      </Button>
    </Section>
  );
}

function DeleteSection({
  environment,
  onDeleted,
}: {
  environment: Environment;
  onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const [isConfirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => environmentsApi.remove(environment.id),
    onSuccess: async () => {
      onDeleted();
      toast.success(`${environment.name} deleted`);
      await refreshEnvironments(queryClient);
    },
  });
  return (
    <Section title="Delete">
      <p className="mb-2 text-muted">
        Only possible while nothing was ever published to it and no service has a credential for it.
        Otherwise switch it off.
      </p>
      <Button onClick={() => setConfirming(true)}>Delete environment</Button>
      <ConfirmDialog
        open={isConfirming}
        onOpenChange={(open) => {
          remove.reset();
          setConfirming(open);
        }}
        title={`Delete ${environment.name}?`}
        confirmLabel="Delete"
        tone="danger"
        pending={remove.isPending}
        error={
          hasCode(remove.error, 'ENVIRONMENT_IN_USE')
            ? 'This environment was used before, so it can only be switched off.'
            : failureText(remove.error)
        }
        onConfirm={() => remove.mutate()}
      >
        <p>This cannot be undone.</p>
      </ConfirmDialog>
    </Section>
  );
}

function Failure({ error }: { error: Error | null }) {
  const text = failureText(error);
  if (!text) {
    return null;
  }
  return (
    <Notice tone="danger" className="mb-3">
      {error instanceof ApiError && error.flowsInUse ? (
        <FlowsInUseList {...error.flowsInUse}>
          {error.flowsInUse.flowCount === 1
            ? 'A flow runs in this environment. Switch it off there first.'
            : `${error.flowsInUse.flowCount} flows run in this environment. Switch them off there first.`}
        </FlowsInUseList>
      ) : (
        text
      )}
    </Notice>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 border-t border-line pt-4">
      <h3 className="mb-1 text-base">{title}</h3>
      {children}
    </section>
  );
}
