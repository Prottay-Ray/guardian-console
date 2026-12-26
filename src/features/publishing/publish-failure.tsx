import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ApiError, failureText, isServerBusy } from '@/api/errors';
import { serverText } from '@/api/server-text';
import type { Flow } from '@/api/types';
import { BusyNotice } from '@/components/busy-notice';
import { Notice } from '@/components/ui/notice';
import { textLink } from '@/components/ui/text-link';
import { problemText } from '@/features/flow-graph';
import { versionQuery } from '@/features/flows';
import { useVisibleProject } from '@/features/projects';

interface PublishFailureProps {
  error: Error | null;
  flow: Flow;
  versionId: number;
}

/** Says why a version cannot run, with every problem in it. */
export function PublishFailure({ error, flow, versionId }: PublishFailureProps) {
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
  const stageName = (key: string | null) =>
    version.data?.graph.stages.find((it) => it.stageKey === key)?.name;
  const missesService = issues?.some((issue) => issue.code === 'SERVICE_NOT_IN_PROJECT');
  return (
    <Notice tone="danger">
      {text}
      {issues && (
        <ul className="mt-1 list-disc pl-5">
          {issues.map((issue, index) => {
            const name = stageName(issue.stageKey);
            return (
              <li key={index}>
                {name && `${name}: `}
                {version.data ? problemText(issue, version.data.graph) : serverText(issue.message)}
              </li>
            );
          })}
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
