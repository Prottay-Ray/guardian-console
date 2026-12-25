import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { servicesApi } from '@/api/endpoints';
import { failureText } from '@/api/errors';
import type { Credential, Environment, IssuedCredential } from '@/api/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyField } from '@/components/ui/copy-field';
import { OneTimeDialog } from '@/components/ui/one-time-dialog';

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
  issued: IssuedCredential;
  environment: Environment;
  onClose: () => void;
}

export function SecretDialog({ issued, environment, onClose }: SecretDialogProps) {
  return (
    <OneTimeDialog
      title={`Connect ${issued.serviceName} to ${environment.name}`}
      description="Give these values to the Guardian SDK in this service. The secret is shown only now. If you lose it, rotate the credential to get another one."
      confirmation="I have stored the secret"
      onClose={onClose}
    >
      <CopyField label="Service name" value={issued.serviceName} />
      <CopyField label="Credential ID" value={String(issued.credentialId)} />
      <CopyField label="Secret" value={issued.secret} />
      <p className="text-muted">
        Keep the secret where the service keeps its other secrets, and never in its code.
      </p>
    </OneTimeDialog>
  );
}
