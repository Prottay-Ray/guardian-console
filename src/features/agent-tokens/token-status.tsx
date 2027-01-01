import type { ReactNode } from 'react';
import type { AgentToken, AgentTokenStatus } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { Badge, type Tone } from '@/components/ui/badge';
import { useMe } from '@/features/auth';
import { inWords, known } from '@/lib/known';

interface StatusText {
  label: string;
  tone: Tone;
  /** It will never work again. */
  hasEnded: boolean;
  /** Why it does not work. `who` begins a sentence, and `whose` stands before a noun. */
  why?: (token: AgentToken, who: string, whose: string) => ReactNode;
}

const STATUSES: Record<AgentTokenStatus, StatusText> = {
  ACTIVE: { label: 'Active', tone: 'success', hasEnded: false },
  SIGN_IN_NEEDED: {
    label: 'Paused',
    tone: 'warning',
    hasEnded: false,
    why: (_, who) =>
      `${who} did not sign in for 7 days. It works again after the next sign-in to Guardian.`,
  },
  EXPIRED: { label: 'Expired', tone: 'neutral', hasEnded: true, why: () => 'Its time is over.' },
  REVOKED: {
    label: 'Revoked',
    tone: 'neutral',
    hasEnded: true,
    why: ({ revokedAt, revokedByName }) => {
      const when = revokedAt !== null && (
        <>
          , <DateTime at={revokedAt} />
        </>
      );
      return revokedByName === null ? (
        <>Ended by Guardian{when}, because a copy of it was used. Connect the agent again.</>
      ) : (
        <>
          By {revokedByName}
          {when}
        </>
      );
    },
  },
  ACCOUNT_CHANGED: {
    label: 'Stopped',
    tone: 'neutral',
    hasEnded: true,
    why: (_, __, whose) =>
      `${whose} password, role, status or way to sign in changed after it was created.`,
  },
};

/** A status that only a newer server knows may still work, so it stays with those that do. */
export function hasEnded({ status }: AgentToken): boolean {
  return known(STATUSES, status)?.hasEnded ?? false;
}

export function TokenStatus({ token }: { token: AgentToken }) {
  const isOwn = useMe().id === token.userId;
  const { label, tone, why } = known(STATUSES, token.status) ?? {
    label: inWords(token.status),
    tone: 'neutral',
  };
  return (
    <>
      <Badge tone={tone}>{label}</Badge>
      {why && (
        <div className="mt-0.5 max-w-64 text-xs text-muted">
          {why(token, isOwn ? 'You' : token.userName, isOwn ? 'Your' : `${token.userName}’s`)}
        </div>
      )}
    </>
  );
}
