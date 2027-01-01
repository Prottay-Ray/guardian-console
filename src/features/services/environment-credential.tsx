import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { servicesApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import type { Credential, Environment, IssuedCredential, Service } from '@/api/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Notice } from '@/components/ui/notice';
import { formatDuration } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { RevokeDialog, SecretDialog } from './credential-dialogs';
import { CredentialList } from './credential-list';
import { canSignIn, credentialState } from './credential-state';
import { credentialsQuery } from './queries';
import { ConfigurationDialog } from './sdk-configuration';

interface EnvironmentCredentialProps {
  service: Service;
  environment: Environment;
  credentials: Credential[];
}

/** The credential of one environment, and what to do with it next. */
export function EnvironmentCredential(props: EnvironmentCredentialProps) {
  const { service, environment, credentials } = props;
  const queryClient = useQueryClient();
  const now = useNow();
  const [isRotating, setRotating] = useState(false);
  const [revoking, setRevoking] = useState<Credential | null>(null);
  const [isConfiguring, setConfiguring] = useState(false);
  // Kept only here, so the secret is gone from memory once the dialog is closed.
  const [issued, setIssued] = useState<IssuedCredential | null>(null);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: credentialsQuery(service.id).queryKey });
  // The newest one, because that is the one to deploy.
  const active = credentials
    .filter((it) => credentialState(it, now) === 'Active')
    .toSorted((a, b) => b.id - a.id)[0];
  const issue = useMutation({
    mutationFn: () =>
      active
        ? servicesApi.rotateCredential(service.id, environment.id)
        : servicesApi.generateCredential(service.id, environment.id),
    gcTime: 0,
    onSuccess: (credential) => {
      setIssued(credential);
      setRotating(false);
      issue.reset();
    },
    onSettled: refresh,
  });
  const failure = hasCode(issue.error, 'NETWORK')
    ? 'The connection broke, so the new secret may be lost. If a new credential shows here, revoke it and create another one.'
    : failureText(issue.error);
  const isOff = service.status !== 'ACTIVE' || environment.status !== 'ACTIVE';
  return (
    <>
      <CredentialList
        environment={environment}
        credentials={credentials}
        now={now}
        onRevoke={setRevoking}
      />
      {failure && !isRotating && <Notice tone="danger">{failure}</Notice>}
      <div className="flex flex-wrap gap-2">
        {active ? (
          <>
            <Button
              aria-label={`Set up the SDK for ${environment.name}`}
              onClick={() => setConfiguring(true)}
            >
              Set up the SDK
            </Button>
            <Button
              aria-label={`Rotate credential for ${environment.name}`}
              disabled={isOff}
              onClick={() => setRotating(true)}
            >
              Rotate
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            aria-label={`Create credential for ${environment.name}`}
            pending={issue.isPending}
            disabled={isOff}
            onClick={() => issue.mutate()}
          >
            Create credential
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={isRotating}
        onOpenChange={(open) => {
          issue.reset();
          setRotating(open);
        }}
        title={`Rotate the credential for ${environment.name}?`}
        confirmLabel="Rotate"
        pending={issue.isPending}
        error={failure}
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
          environment={environment}
          isInUse={canSignIn(revoking, now)}
          onClose={() => setRevoking(null)}
          onRevoked={refresh}
        />
      )}
      {isConfiguring && active && (
        <ConfigurationDialog
          serviceId={service.id}
          serviceName={service.name}
          environment={environment}
          credentialId={active.id}
          onClose={() => setConfiguring(false)}
        />
      )}
      {issued && (
        <SecretDialog
          serviceId={service.id}
          issued={issued}
          environment={environment}
          onClose={() => setIssued(null)}
        />
      )}
    </>
  );
}
