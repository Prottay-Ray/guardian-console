import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ApiError, failureText, isServerBusy } from '@/api/errors';
import type { Flow, FlowGraph, ValidationIssue } from '@/api/types';
import { BusyNotice } from '@/components/busy-notice';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { problemText } from '@/features/flow-graph';
import { versionQuery } from '@/features/flows';
import { useVisibleProject } from '@/features/projects';
import { known } from '@/lib/known';

/** A finalized version cannot be changed, so the way out is another one than in the editor. */
const PROBLEMS: Record<string, string> = {
  INACTIVE_SERVICE: 'The service is switched off. Activate it, or publish another version.',
  SERVICE_NOT_IN_PROJECT:
    'The project does not have the service. Ask an administrator to assign it, or publish another version.',
  COOKIE_AFTER_LOOKUP:
    'Client-side storage would give the run to whoever sends the request. Publish a version that keeps it server-side.',
};

interface PublishFailureProps {
  error: Error | null;
  flow: Flow;
  versionId: number;
  /** What did not work, above the reasons why the version cannot run. */
  headline?: string;
}

/** Says why a version cannot run, with every problem in it. */
export function PublishFailure({
  error,
  flow,
  versionId,
  headline = 'This version cannot run now.',
}: PublishFailureProps) {
  const issues = error instanceof ApiError ? error.flowIssues?.errors : undefined;
  const version = useQuery({ ...versionQuery(flow.id, versionId), enabled: Boolean(issues) });
  const project = useVisibleProject(flow.project.id);
  const text = failureText(error);
  if (!text) {
    return null;
  }
  if (isServerBusy(error)) {
    return <BusyNotice error={error} />;
  }
  const missesService = issues?.some((issue) => issue.code === 'SERVICE_NOT_IN_PROJECT');
  return (
    <Notice tone="danger">
      {issues ? headline : text}
      {issues && (
        <ul className="mt-1 list-disc pl-5">
          {/* One cause can stop many stages, and is told once for all of them. */}
          {[...reasonsOf(issues, version.data?.graph)].map(([reason, names]) => (
            <li key={reason}>
              {names.length > 0 && `${names.join(', ')}: `}
              {reason}
            </li>
          ))}
        </ul>
      )}
      {missesService && project && (
        <Link
          to="/projects/$projectId"
          params={{ projectId: project.id }}
          search={{ tab: 'services' }}
          className={textLink()}
        >
          Services of {project.name}
        </Link>
      )}
    </Notice>
  );
}

/** Each reason, with the names of the stages that it stops. */
function reasonsOf(errors: readonly ValidationIssue[], graph: FlowGraph | undefined) {
  const reasons = new Map<string, string[]>();
  for (const issue of errors) {
    const reason =
      known(PROBLEMS, issue.code) ?? (graph ? problemText(issue, graph, 'error') : issue.message);
    const name = graph?.stages.find((it) => it.stageKey === issue.stageKey)?.name;
    reasons.set(reason, [...(reasons.get(reason) ?? []), ...(name ? [name] : [])]);
  }
  return reasons;
}
