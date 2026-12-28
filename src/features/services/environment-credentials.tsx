import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { servicesApi } from '@/api/endpoints';
import { failureText, hasCode } from '@/api/errors';
import type { Credential, Environment, IssuedCredential, Service } from '@/api/types';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Notice } from '@/components/ui/notice';
import { formatDuration } from '@/lib/format';
import { useNow } from '@/lib/use-now';
import { AllowedNetworks } from './allowed-networks';
import { RevokeDialog, SecretDialog } from './credential-dialogs';
import { ConnectionState } from './connection-state';
import { credentialState } from './credential-state';
import { CredentialTable } from './credential-table';
import { credentialsQuery } from './queries';
import { ConfigurationDialog } from './sdk-configuration';

interface EnvironmentCredentialsProps {
  service: Service;
  environment: Environment;
  credentials: Credential[];
}

export function EnvironmentCredentials(props: EnvironmentCredentialsProps) {
  const { service, environment, credentials } = props;
  const queryClient = useQueryClient();
  const now = useNow();
  const [isRotating, setRotating] = useState(false);
  const [revoking, setRevoking] = useState<Credential | null>(null);
  // Kept only here, so the secret is gone from memory once the dialog is closed.
  const [isConfiguring, setConfiguring] = useState(false);
  const [issued, setIssued] = useState<IssuedCredential | null>(null);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: credentialsQuery(service.id).queryKey });
  // The newest one, because that is the one to deploy.
  const active = credentials
    .filter((it) => credentialState(it, now) === 'Active')
    .toSorted((a, b) => b.id - a.id)[0];
  const hasActive = active !== undefined;
  const canSignIn = credentials.some((it) =>
    ['Active', 'Retiring'].includes(credentialState(it, now)),
  );
  const issue = useMutation({
    mutationFn: () =>
      hasActive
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
    ? 'The connection broke, so the new secret may be lost. If the list below shows a new credential, revoke it and generate another one.'
    : failureText(issue.error);
  const isOff = service.status !== 'ACTIVE' || environment.status !== 'ACTIVE';
  return (
    <section aria-label={environment.name} className="border-t border-line">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
        <h3>{environment.name}</h3>
        {environment.status === 'INACTIVE' && <StatusBadge status="INACTIVE" />}
        {credentials.length === 0 && (
          <p className="min-w-0 flex-1 text-muted max-sm:order-last max-sm:basis-full">
            No credential yet, so the service cannot connect here.
          </p>
        )}
        {active && (
          <Button
            size="sm"
            className="ml-auto"
            aria-label={`Configuration for ${environment.name}`}
            onClick={() => setConfiguring(true)}
          >
            Configuration
          </Button>
        )}
        <Button
          size="sm"
          className={hasActive ? undefined : 'ml-auto'}
          aria-label={`${hasActive ? 'Rotate' : 'Generate'} credential for ${environment.name}`}
          pending={issue.isPending && !isRotating}
          disabled={isOff}
          onClick={() => (hasActive ? setRotating(true) : issue.mutate())}
        >
          {hasActive ? 'Rotate' : 'Generate credential'}
        </Button>
      </div>
      {failure && !isRotating && (
        <Notice tone="danger" className="mx-5 mb-4">
          {failure}
        </Notice>
      )}
      {credentials.length > 0 && (
        <>
          <div className="px-5 pb-3">
            <ConnectionState
              service={service}
              environment={environment}
              firstCredentialAt={credentials.map((it) => it.createdAt).toSorted()[0]}
            />
          </div>
          <h4 className="px-5 pb-2 font-medium">Credentials</h4>
          <CredentialTable
            label={`Credentials for ${environment.name}`}
            credentials={credentials}
            now={now}
            onRevoke={setRevoking}
          />
        </>
      )}
      <AllowedNetworks service={service} environment={environment} canSignIn={canSignIn} />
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
          isInUse={['Active', 'Retiring'].includes(credentialState(revoking, now))}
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
    </section>
  );
}
