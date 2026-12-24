import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { servicesApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import type { Credential, IssuedCredential, Service } from '@/api/types';
import { Badge, type Tone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyField } from '@/components/ui/copy-field';
import { Notice } from '@/components/ui/notice';
import { OneTimeDialog } from '@/components/ui/one-time-dialog';
import { Panel } from '@/components/ui/page';
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { useActorName } from '@/features/auth';
import { formatDateTime, formatDuration } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { credentialsQuery } from './queries';

export type CredentialState = 'Active' | 'Retiring' | 'Expired' | 'Revoked';

/** The server leaves a credential as RETIRING after its end date, although it no longer works. */
export function credentialState(credential: Credential, now: number): CredentialState {
  if (credential.status === 'REVOKED') {
    return 'Revoked';
  }
  if (credential.expiresAt !== null && Date.parse(credential.expiresAt) <= now) {
    return 'Expired';
  }
  return credential.status === 'RETIRING' ? 'Retiring' : 'Active';
}

const TONES: Record<CredentialState, Tone> = {
  Active: 'success',
  Retiring: 'warning',
  Expired: 'neutral',
  Revoked: 'neutral',
};

export function CredentialsPanel({ service }: { service: Service }) {
  const queryClient = useQueryClient();
  const now = useNow();
  const credentials = useQuery(credentialsQuery(service.id));
  const [isRotating, setRotating] = useState(false);
  const [revoking, setRevoking] = useState<Credential | null>(null);
  // Kept only here, so the secret is gone from memory once the dialog is closed.
  const [issued, setIssued] = useState<IssuedCredential | null>(null);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: credentialsQuery(service.id).queryKey });
  const active = credentials.data?.find((it) => credentialState(it, now) === 'Active');
  const issue = useMutation({
    mutationFn: () =>
      active
        ? servicesApi.rotateCredential(service.id)
        : servicesApi.generateCredential(service.id),
    gcTime: 0,
    onSuccess: (credential) => {
      setIssued(credential);
      setRotating(false);
      issue.reset();
    },
    onSettled: refresh,
  });
  const issueFailure = hasCode(issue.error, 'NETWORK')
    ? 'The connection broke, so the new secret may be lost. If the list below shows a new credential, revoke it and generate another one.'
    : failureText(issue.error);
  const isInactive = service.status !== 'ACTIVE';

  const action = active ? (
    <Button onClick={() => setRotating(true)} disabled={isInactive}>
      Rotate
    </Button>
  ) : (
    <Button
      variant="primary"
      pending={issue.isPending}
      disabled={isInactive || !credentials.data}
      onClick={() => issue.mutate()}
    >
      Generate credential
    </Button>
  );

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-4 p-5">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-base">Credentials</h2>
          <p className="text-muted">
            {isInactive
              ? 'Activate the service to generate or rotate credentials.'
              : 'The SDK signs in to Guardian with these.'}
          </p>
        </div>
        {action}
      </div>
      {issueFailure && !isRotating && (
        <Notice tone="danger" className="mx-5 mb-4">
          {issueFailure}
        </Notice>
      )}
      <div className="border-t border-line">
        {credentials.isPending ? (
          <LoadingRows rows={2} />
        ) : credentials.isLoadingError ? (
          <ErrorState error={credentials.error} onRetry={() => void credentials.refetch()} />
        ) : credentials.data.length === 0 ? (
          <EmptyState title="No credentials yet" icon={KeyRound}>
            Generate one and add it to the configuration of the service.
          </EmptyState>
        ) : (
          <CredentialTable credentials={credentials.data} now={now} onRevoke={setRevoking} />
        )}
      </div>
      <ConfirmDialog
        open={isRotating}
        onOpenChange={(open) => {
          issue.reset();
          setRotating(open);
        }}
        title="Rotate the credential?"
        confirmLabel="Rotate"
        pending={issue.isPending}
        error={issueFailure}
        onConfirm={() => issue.mutate()}
      >
        <p>You get a new secret, which is shown once.</p>
        <p>
          {service.credentialRotationGracePeriodMs === 0
            ? 'The grace period is zero, so the current secret stops working at once and the service cannot connect until it has the new one.'
            : `The current secret keeps working for ${formatDuration(service.credentialRotationGracePeriodMs)}. Deploy the new one before then.`}
        </p>
      </ConfirmDialog>
      {revoking && (
        <RevokeDialog
          credential={revoking}
          serviceId={service.id}
          isInUse={['Active', 'Retiring'].includes(credentialState(revoking, now))}
          onClose={() => setRevoking(null)}
          onRevoked={refresh}
        />
      )}
      {issued && <SecretDialog issued={issued} onClose={() => setIssued(null)} />}
    </Panel>
  );
}

function CredentialTable({
  credentials,
  now,
  onRevoke,
}: {
  credentials: Credential[];
  now: number;
  onRevoke: (credential: Credential) => void;
}) {
  const actorName = useActorName();
  return (
    <Table
      label="Credentials"
      head={
        <>
          <Th>ID</Th>
          <Th>State</Th>
          <Th>Created</Th>
          <Th>Ends</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </>
      }
    >
      {credentials.map((credential) => {
        const state = credentialState(credential, now);
        const end = credential.revokedAt ?? credential.expiresAt;
        return (
          <Tr key={credential.id}>
            <Td className="font-mono">{credential.id}</Td>
            <Td>
              <Badge tone={TONES[state]}>{state}</Badge>
            </Td>
            <Td>
              {formatDateTime(credential.createdAt)}
              <div className="text-xs text-muted">
                {actorName(credential.createdBy, credential.createdByName)}
              </div>
            </Td>
            <Td>
              {end ? formatDateTime(end) : 'No end date'}
              {state === 'Revoked' && (
                <div className="text-xs text-muted">
                  Revoked by {actorName(credential.revokedBy, credential.revokedByName)}
                </div>
              )}
            </Td>
            <Td className="text-right">
              {(state === 'Active' || state === 'Retiring') && (
                <Button
                  size="sm"
                  aria-label={`Revoke credential ${credential.id}`}
                  onClick={() => onRevoke(credential)}
                >
                  Revoke
                </Button>
              )}
            </Td>
          </Tr>
        );
      })}
    </Table>
  );
}

function RevokeDialog({
  credential,
  serviceId,
  isInUse,
  onClose,
  onRevoked,
}: {
  credential: Credential;
  serviceId: number;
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
      destructive
      pending={revoke.isPending}
      error={failureText(revoke.error)}
      onConfirm={() => revoke.mutate()}
    >
      <p>
        {isInUse
          ? 'It stops working at once. A service that still uses it can no longer connect to Guardian.'
          : 'It has already stopped working.'}
      </p>
      <p>This cannot be undone. To replace a secret without an interruption, use Rotate.</p>
    </ConfirmDialog>
  );
}

function SecretDialog({ issued, onClose }: { issued: IssuedCredential; onClose: () => void }) {
  return (
    <OneTimeDialog
      title="Store the new secret"
      description="Guardian shows this secret only now. If you lose it, rotate the credential to get another one."
      confirmation="I have stored the secret"
      onClose={onClose}
    >
      <CopyField label="Service name" value={issued.serviceName} />
      <CopyField label="Credential ID" value={String(issued.credentialId)} />
      <CopyField label="Secret" value={issued.secret} />
    </OneTimeDialog>
  );
}
