import { Link } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import type { EditorSessionSummary } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { DiscardChangesDialog } from './discard-changes-dialog';

interface SessionNoticeProps {
  session: EditorSessionSummary;
  flowName: string;
  /** Left out when the page already has a button that opens this session. */
  openLabel?: string;
  children: ReactNode;
}

/** Tells about an editing session with unsaved changes, and lets people open or discard it. */
export function SessionNotice({ session, flowName, openLabel, children }: SessionNoticeProps) {
  const [isDiscarding, setDiscarding] = useState(false);
  return (
    <Notice
      tone={session.stale ? 'warning' : 'info'}
      action={
        <>
          {openLabel && (
            <Button size="sm" asChild>
              <Link to="/editor/$sessionId" params={{ sessionId: session.id }}>
                {openLabel}
              </Link>
            </Button>
          )}
          <Button size="sm" onClick={() => setDiscarding(true)}>
            Discard changes
          </Button>
        </>
      }
    >
      {children}
      {isDiscarding && (
        <DiscardChangesDialog
          session={session}
          flowName={flowName}
          onClose={() => setDiscarding(false)}
        />
      )}
    </Notice>
  );
}
