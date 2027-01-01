import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import type { Credential, Environment } from '@/api/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DateTime } from '@/components/ui/date-time';
import { Menu, MenuItem } from '@/components/ui/menu';
import { TextButton } from '@/components/ui/text-link';
import { useActorName } from '@/features/auth';
import { plural } from '@/lib/format';
import { canSignIn, CREDENTIAL_TONES, credentialState } from './credential-state';

interface CredentialListProps {
  environment: Environment;
  credentials: Credential[];
  now: number;
  onRevoke: (credential: Credential) => void;
}

/** Those that work, and the ended ones only for somebody who looks for them. */
export function CredentialList({ environment, credentials, now, onRevoke }: CredentialListProps) {
  const [showsEnded, setShowsEnded] = useState(false);
  const newestFirst = credentials.toSorted((a, b) => b.id - a.id);
  const working = newestFirst.filter((it) => canSignIn(it, now));
  const ended = newestFirst.filter((it) => !canSignIn(it, now));
  const rows = (shown: Credential[]) =>
    shown.map((it) => (
      <CredentialRow key={it.id} credential={it} now={now} onRevoke={() => onRevoke(it)} />
    ));
  return (
    <>
      {working.length > 0 ? (
        <ul
          aria-label={`Credentials for ${environment.name}`}
          className="flex w-full flex-col gap-2"
        >
          {rows(working)}
        </ul>
      ) : (
        <p className="text-muted">None, so the service cannot connect here.</p>
      )}
      {ended.length > 0 && (
        <div className="order-last w-full text-xs">
          <TextButton
            aria-expanded={showsEnded}
            aria-label={`${showsEnded ? 'Hide' : 'Show'} ended credentials for ${environment.name}`}
            onClick={() => setShowsEnded(!showsEnded)}
          >
            {showsEnded
              ? 'Hide ended credentials'
              : `Show ${plural(ended.length, 'ended credential')}`}
          </TextButton>
          {showsEnded && (
            <ul
              aria-label={`Ended credentials for ${environment.name}`}
              className="mt-2 flex max-h-60 flex-col gap-2 overflow-y-auto"
            >
              {rows(ended)}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

interface CredentialRowProps {
  credential: Credential;
  now: number;
  onRevoke: () => void;
}

function CredentialRow({ credential, now, onRevoke }: CredentialRowProps) {
  const actorName = useActorName();
  const state = credentialState(credential, now);
  const { id, createdAt, expiresAt, revokedAt } = credential;
  return (
    <li className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <span>
            ID <span className="font-mono">{id}</span>
          </span>
          <Badge tone={CREDENTIAL_TONES[state]}>{state}</Badge>
        </div>
        <p className="text-xs break-words text-muted">
          Created <DateTime at={createdAt} /> ·{' '}
          {actorName(credential.createdBy, credential.createdByName)}
        </p>
        {revokedAt ? (
          <p className="text-xs break-words text-muted">
            Revoked <DateTime at={revokedAt} /> ·{' '}
            {actorName(credential.revokedBy, credential.revokedByName)}
          </p>
        ) : (
          expiresAt && (
            <p className="text-xs text-muted">
              {state === 'Expired' ? 'Worked until' : 'Works until'} <DateTime at={expiresAt} />
            </p>
          )
        )}
      </div>
      {canSignIn(credential, now) && (
        <Menu
          trigger={
            <Button variant="ghost" size="icon" aria-label={`More for credential ${id}`}>
              <Ellipsis aria-hidden />
            </Button>
          }
        >
          <MenuItem onSelect={onRevoke}>Revoke</MenuItem>
        </Menu>
      )}
    </li>
  );
}
