import { Link } from '@tanstack/react-router';
import type { AgentToken } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useIsAdmin } from '@/features/auth';
import { cn } from '@/lib/cn';
import { TokenReach } from './token-reach';
import { hasEnded, TokenStatus } from './token-status';

interface TokenTableProps {
  label: string;
  tokens: AgentToken[];
  /** Says whose token each one is. */
  showsPerson: boolean;
  /** The one that a link leads to. */
  linkedId: number | undefined;
  onRevoke: (token: AgentToken) => void;
}

export function TokenTable({ label, tokens, showsPerson, linkedId, onRevoke }: TokenTableProps) {
  return (
    <Table
      label={label}
      head={
        <>
          <Th>Name</Th>
          {showsPerson && <Th>Person</Th>}
          <Th>Can reach</Th>
          <Th>Last used</Th>
          <Th>Ends</Th>
          <Th>Status</Th>
          <Th>
            <span className="sr-only">Actions</span>
          </Th>
        </>
      }
    >
      {tokens.map((token) => (
        <TokenRow
          key={token.id}
          token={token}
          showsPerson={showsPerson}
          isLinked={token.id === linkedId}
          onRevoke={() => onRevoke(token)}
        />
      ))}
    </Table>
  );
}

interface TokenRowProps {
  token: AgentToken;
  showsPerson: boolean;
  isLinked: boolean;
  onRevoke: () => void;
}

function TokenRow({ token, showsPerson, isLinked, onRevoke }: TokenRowProps) {
  // Only administrators can read the audit log.
  const isAdmin = useIsAdmin();
  return (
    <Tr
      ref={isLinked ? show : undefined}
      aria-current={isLinked || undefined}
      className={cn('align-top', isLinked && 'bg-accent-soft hover:bg-accent-soft')}
    >
      <Td className="min-w-40">
        <span className="font-medium break-words">{token.name}</span>
        <div className="text-xs text-muted">
          {token.readOnly ? 'Can only read' : 'Can read, save drafts and publish'}
        </div>
        {token.readsAuditLog && (
          <div className="text-xs text-muted">Can also read the audit log</div>
        )}
        {token.browserSignIn && (
          <div className="text-xs wrap-anywhere text-muted">
            Signed in with the browser
            {token.clientName !== null && (
              <>
                , calls itself <bdi>“{token.clientName}”</bdi>
              </>
            )}
          </div>
        )}
      </Td>
      {showsPerson && (
        <Td label="Person">
          <Link
            to="/users"
            search={{ user: token.userId }}
            className={textLink({ variant: 'title' })}
          >
            {token.userName}
          </Link>
        </Td>
      )}
      <Td label="Can reach" className="max-w-64 wrap-anywhere">
        <TokenReach token={token} />
      </Td>
      <Td label="Last used">
        {token.lastUsedAt === null ? (
          <span className="text-muted">Never</span>
        ) : (
          <DateTime at={token.lastUsedAt} />
        )}
        {token.lastUsedAddress !== null && (
          <div className="font-mono text-xs break-all text-muted">{token.lastUsedAddress}</div>
        )}
      </Td>
      <Td label="Ends">
        <DateTime at={token.expiresAt} />
      </Td>
      <Td label="Status">
        <TokenStatus token={token} />
      </Td>
      <Td className="py-1.5 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-3">
          {isAdmin && (
            <Link
              to="/audit"
              search={{ agent: token.id }}
              aria-label={`Changes by ${token.name}`}
              className={textLink()}
            >
              Changes
            </Link>
          )}
          {!hasEnded(token) && (
            <Button size="sm" aria-label={`Revoke ${token.name}`} onClick={onRevoke}>
              Revoke
            </Button>
          )}
        </div>
      </Td>
    </Tr>
  );
}

function show(row: HTMLElement | null) {
  row?.scrollIntoView({ block: 'nearest' });
}
