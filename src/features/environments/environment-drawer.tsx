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
import { ProtectionSwitch } from './protection-switch';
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
      {environment.type === 'PRODUCTION' && (
        <p className="mt-4 text-muted">
          It is always protected: only managers and administrators change what runs here.
        </p>
      )}
      {isStaging && (
        <>
          <ProtectionSection environment={environment} />
          <StatusSection environment={environment} />
          <DeleteSection environment={environment} onDeleted={onClose} />
        </>
      )}
    </Dialog>
  );
}

function ProtectionSection({ environment }: { environment: Environment }) {
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (isProtected: boolean) =>
      environmentsApi.update(environment.id, { protected: isProtected }),
    onSuccess: async (saved) => {
      await refreshEnvironments(queryClient);
      toast.success(`${saved.name} is ${saved.protected ? 'protected' : 'no longer protected'}`);
    },
  });
  return (
    <Section title="Protection">
      <Failure
        error={change.error}
        flowsText={(count) =>
          `${count === 1 ? 'A flow has' : `${count} flows have`} settings for audiences here, and a protected environment allows none. Remove these settings first. If one was just extended to the whole environment, wait until its version has started.`
        }
      />
      <ProtectionSwitch
        checked={change.isPending ? change.variables : environment.protected}
        pending={change.isPending}
        onChange={(isProtected) => change.mutate(isProtected)}
      />
    </Section>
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
      <Failure
        error={change.error}
        flowsText={(count) =>
          count === 1
            ? 'A flow runs in this environment. Switch it off there first.'
            : `${count} flows run in this environment. Switch them off there first.`
        }
      />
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

interface FailureProps {
  error: Error | null;
  /** What the flows that stand in the way have to do with it. */
  flowsText: (count: number) => string;
}

function Failure({ error, flowsText }: FailureProps) {
  const text = failureText(error);
  if (!text) {
    return null;
  }
  return (
    <Notice tone="danger" className="mb-3">
      {error instanceof ApiError && error.flowsInUse ? (
        <FlowsInUseList {...error.flowsInUse}>
          {flowsText(error.flowsInUse.flowCount)}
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
