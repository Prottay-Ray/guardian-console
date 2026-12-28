import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { servicesApi } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { Credential, Environment, IssuedCredential } from '@/api/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyField } from '@/components/ui/copy-field';
import { OneTimeDialog } from '@/components/ui/one-time-dialog';
import { ConnectionCheck } from './connection-check';
import { SdkConfiguration } from './sdk-configuration';

export function RevokeDialog({
  credential,
  serviceId,
  environment,
  isInUse,
  onClose,
  onRevoked,
}: {
  credential: Credential;
  serviceId: number;
  environment: Environment;
  isInUse: boolean;
  onClose: () => void;
  onRevoked: () => Promise<void>;
}) {
  const revoke = useMutation({
    mutationFn: () => servicesApi.revokeCredential(serviceId, credential.id),
    onSuccess: async () => {
      await onRevoked();
      onClose();
      toast.success(`Credential ${credential.id} revoked`);
    },
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={onClose}
      title={`Revoke credential ${credential.id}?`}
      confirmLabel="Revoke"
      tone="danger"
      pending={revoke.isPending}
      error={failureText(revoke.error)}
      onConfirm={() => revoke.mutate()}
    >
      <p>
        {isInUse
          ? `It stops working at once. A service that still uses it can no longer connect to Guardian in ${environment.name}.`
          : 'It has already stopped working.'}
      </p>
      <p>This cannot be undone. To replace a secret without an interruption, use Rotate.</p>
    </ConfirmDialog>
  );
}

interface SecretDialogProps {
  serviceId: number;
  issued: IssuedCredential;
  environment: Environment;
  onClose: () => void;
}

export function SecretDialog({ serviceId, issued, environment, onClose }: SecretDialogProps) {
  return (
    <OneTimeDialog
      title={`Connect ${issued.serviceName} to ${environment.name}`}
      description="The secret is shown only now. If you lose it, rotate the credential to get another one. You can see everything else again later."
      confirmation="I have stored the secret"
      className="max-w-3xl"
      status={
        <ConnectionCheck
          serviceId={serviceId}
          environmentId={environment.id}
          credentialId={issued.credentialId}
        />
      }
      onClose={onClose}
    >
      <CopyField
        label="Secret"
        value={issued.secret}
        hint="Only the secret itself, for the place where you keep your secrets. Step 3 has a line for the terminal."
      />
      <SdkConfiguration
        serviceId={serviceId}
        serviceName={issued.serviceName}
        environment={environment}
        credentialId={issued.credentialId}
        secret={issued.secret}
      />
    </OneTimeDialog>
  );
}
