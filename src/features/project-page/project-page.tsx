import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { hasAccess } from '@/api/access';
import { hasCode } from '@/api/errors';
import { QueryPanel } from '@/components/query-panel';
import { Page } from '@/components/ui/page';
import { Tabs } from '@/components/ui/tabs';
import { textLink } from '@/components/ui/text-link';
import { useIsAdmin } from '@/features/auth';
import { PeoplePanel } from '@/features/people';
import { projectQuery } from '@/features/projects';
import { ProjectFlows } from './project-flows';
import type { ProjectTab } from './project-search';
import { ProjectServices } from './project-services';
import { ProjectSettings } from './project-settings';

export function ProjectPage() {
  const { projectId } = useParams({ from: '/signed-in/layout/projects/$projectId' });
  const { tab } = useSearch({ from: '/signed-in/layout/projects/$projectId' });
  const navigate = useNavigate({ from: '/projects/$projectId' });
  const isAdmin = useIsAdmin();
  const project = useQuery(projectQuery(projectId));
  const back = (
    <Link to="/projects" className={textLink({ variant: 'muted' })}>
      Projects
    </Link>
  );
  // A project that someone lost access to can still be in the cache.
  if (!project.data || hasCode(project.error, 'NOT_FOUND')) {
    return (
      <Page title="Project" back={back}>
        <QueryPanel query={project} what="project">
          {() => null}
        </QueryPanel>
      </Page>
    );
  }
  const { name, description } = project.data;
  const tabs: { value: ProjectTab; label: string; content: ReactNode }[] = [
    { value: 'flows', label: 'Flows', content: <ProjectFlows project={project.data} /> },
    { value: 'services', label: 'Services', content: <ProjectServices project={project.data} /> },
  ];
  if (hasAccess(project.data, 'MANAGER')) {
    tabs.push(
      {
        value: 'people',
        label: 'People',
        content: (
          <PeoplePanel target={{ projectId }} what="this project">
            People added here have access to every flow of the project.
          </PeoplePanel>
        ),
      },
      {
        value: 'settings',
        label: 'Settings',
        content: <ProjectSettings key={projectId} project={project.data} />,
      },
    );
  }
  return (
    <Page
      title={name}
      back={back}
      description={description}
      actions={
        isAdmin && (
          <Link to="/audit" search={{ project: projectId }} className={textLink()}>
            Audit log
          </Link>
        )
      }
    >
      <Tabs
        label="Project"
        value={tabs.find((it) => it.value === tab)?.value ?? 'flows'}
        onChange={(next) => void navigate({ search: { tab: next }, replace: true })}
        tabs={tabs}
      />
    </Page>
  );
}
