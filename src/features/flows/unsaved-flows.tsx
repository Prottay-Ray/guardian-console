import { useQueries } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { hasCode } from '@/api/errors';
import type { EditorSessionSummary } from '@/api/types';
import { DateTime } from '@/components/ui/date-time';
import { TextButton } from '@/components/ui/text-link';
import { OpenSessionsError, useOpenSessions } from './open-sessions';
import { flowQuery } from './queries';
import { SessionNotice } from './session-notice';

/** With more, they would push the flows off the screen. */
const FIRST = 3;

interface UnsavedFlowsProps {
  /** Shows only those with this in their name, as the server does for the flows. */
  name?: string;
}

/** Changes to flows that have no page: never saved as a draft, or deleted in the meantime. */
export function UnsavedFlows({ name = '' }: UnsavedFlowsProps) {
  const { unsaved, hasFailed, retry } = useUnsavedFlows(name);
  const headingId = useId();
  const [showsAll, setShowsAll] = useState(false);
  if (hasFailed) {
    return <OpenSessionsError onRetry={retry} />;
  }
  if (unsaved.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={headingId} className="text-base">
          Your unsaved flows
        </h2>
        {/* Before the list, so that the next key leads to what it has just shown. */}
        {unsaved.length > FIRST && (
          <TextButton aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
            {showsAll ? `Show only the newest ${FIRST}` : `Show all ${unsaved.length}`}
          </TextButton>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {(showsAll ? unsaved : unsaved.slice(0, FIRST)).map((session) => (
          <li key={session.id}>
            <UnsavedFlow session={session} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function UnsavedFlow({ session }: { session: EditorSessionSummary }) {
  const name = <strong className="font-medium">{session.flowName}</strong>;
  const until = <DateTime at={session.expiresAt} />;
  const isNew = session.flowId === null;
  return (
    <SessionNotice
      session={session}
      flowName={session.flowName}
      openLabel={isNew ? 'Continue editing' : 'Open changes'}
    >
      {isNew ? (
        <>
          {name} has not been saved as a draft yet. Guardian keeps it until {until}.
        </>
      ) : (
        <>
          {name} was deleted, so your changes to it can no longer be saved. You can still open them
          to download a copy. Guardian keeps them until {until}.
        </>
      )}
    </SessionNotice>
  );
}

/** Newest first. */
export function useUnsavedFlows(name: string) {
  const { sessions, hasFailed, retry } = useOpenSessions();
  const deletedFlows = useDeletedFlows(sessions);
  const unsaved = sessions.filter(
    ({ flowId, stale, flowName }) =>
      (flowId === null || (stale && deletedFlows.has(flowId))) &&
      flowName.toLowerCase().includes(name.toLowerCase()),
  );
  return { unsaved, hasFailed, retry };
}

/**
 * A stale session's flow was changed or deleted. Only the flow itself tells which, because the list
 * may leave it out for other reasons. Any other failure says nothing about the flow.
 */
function useDeletedFlows(sessions: EditorSessionSummary[]): ReadonlySet<number> {
  const flowIds = [
    ...new Set(sessions.flatMap(({ stale, flowId }) => (stale && flowId !== null ? flowId : []))),
  ];
  const answers = useQueries({ queries: flowIds.map(flowQuery) });
  return new Set(flowIds.filter((_, position) => hasCode(answers[position]?.error, 'NOT_FOUND')));
}
