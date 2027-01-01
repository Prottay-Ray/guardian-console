import type { EditorSessionSummary } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { SessionNotice } from '@/features/flows';

interface UnsavedChangesProps {
  session: EditorSessionSummary;
  flowName: string;
  /** The one that "Continue editing" at the top of the page opens too. */
  isCurrent: boolean;
}

export function UnsavedChanges({ session, flowName, isCurrent }: UnsavedChangesProps) {
  const started = <DateTime at={session.createdAt} />;
  return (
    <SessionNotice
      session={session}
      flowName={flowName}
      openLabel={isCurrent ? 'Continue editing' : 'Open changes'}
    >
      {session.stale ? (
        <>
          The changes you started on {started} can no longer be saved, because this flow has changed
          since then. You can still open them to download a copy.
        </>
      ) : isCurrent ? (
        'You have changes that are not in a draft yet.'
      ) : (
        <>You also have older changes, started on {started}, that are not in a draft yet.</>
      )}{' '}
      Guardian keeps them until <DateTime at={session.expiresAt} />.
    </SessionNotice>
  );
}
