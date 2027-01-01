import type { Credential } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { useActorName } from '@/features/auth';
import { CREDENTIAL_TONES, credentialState } from './credential-state';

export function CredentialTable({
  label,
  credentials,
  now,
  onRevoke,
}: {
  label: string;
  credentials: Credential[];
  now: number;
  onRevoke: (credential: Credential) => void;
}) {
  const actorName = useActorName();
  return (
    <Table
      label={label}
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
            <Td label="ID" className="font-mono">
              {credential.id}
            </Td>
            <Td label="State">
              <Badge tone={CREDENTIAL_TONES[state]}>{state}</Badge>
            </Td>
            <Td label="Created">
              <DateTime at={credential.createdAt} />
              <div className="text-xs text-muted">
                {actorName(credential.createdBy, credential.createdByName)}
              </div>
            </Td>
            <Td label="Ends">
              {end ? <DateTime at={end} /> : 'No end date'}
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
