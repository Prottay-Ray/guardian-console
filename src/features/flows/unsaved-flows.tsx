import { useQueries } from '@tanstack/react-query';
import { hasCode } from '@/api/errors';
import type { EditorSessionSummary } from '@/api/types';
import { formatDateTime } from '@/lib/format';
import { OpenSessionsError, useOpenSessions } from './open-sessions';
import { flowQuery } from './queries';
import { SessionNotice } from './session-notice';

/** Changes to flows that have no page: never saved as a draft, or deleted in the meantime. */
export function UnsavedFlows() {
  const { sessions, hasFailed, retry } = useOpenSessions();
  const deletedFlows = useDeletedFlows(sessions);
  if (hasFailed) {
    return <OpenSessionsError onRetry={retry} />;
  }
  return sessions.map((session) => {
    const name = <strong className="font-medium">{session.flowName}</strong>;
    const until = formatDateTime(session.expiresAt);
    if (session.flowId === null) {
      return (
        <SessionNotice
          key={session.id}
          session={session}
          flowName={session.flowName}
          openLabel="Continue editing"
        >
          {name} has not been saved as a draft yet. Guardian keeps it until {until}.
        </SessionNotice>
      );
    }
    return (
      session.stale &&
      deletedFlows.has(session.flowId) && (
        <SessionNotice
          key={session.id}
          session={session}
          flowName={session.flowName}
          openLabel="Open changes"
        >
          {name} was deleted, so your changes to it can no longer be saved. You can still open them
          to download a copy. Guardian keeps them until {until}.
        </SessionNotice>
      )
    );
  });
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
