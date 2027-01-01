import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { FolderOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import { ACCESS_LABELS, hasAccess } from '@/api/access';
import { projectsApi } from '@/api/endpoints';
import type { Project } from '@/api/types';
import { CreateDialog } from '@/components/details-form';
import { QueryPanel } from '@/components/query-panel';
import { DateTime } from '@/components/ui/date-time';
import { Button } from '@/components/ui/button';
import { Page } from '@/components/ui/page';
import { EmptyState } from '@/components/ui/states';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { textLink } from '@/components/ui/text-link';
import { useIsAdmin, useMe } from '@/features/auth';
import { projectsQuery, refreshProjects } from '@/features/projects';
import { textFor } from '@/lib/known';
import { FirstSteps } from './first-steps';

export function ProjectsPage() {
  const me = useMe();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // The counts also change with work on other pages.
  const projects = useQuery({ ...projectsQuery, staleTime: 0 });
  const [isCreating, setCreating] = useState(false);
  const canCreate = isAdmin || projects.data?.some((project) => hasAccess(project, 'MANAGER'));
  return (
    <Page
      title="Projects"
      description="Flows that belong together, the services they use, and the people who work on them."
      actions={
        canCreate && (
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus aria-hidden /> New project
          </Button>
        )
      }
    >
      {isAdmin && <FirstSteps />}
      <QueryPanel query={projects}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              title="You are not in a project yet"
              icon={FolderOpen}
              action={
                <Button asChild>
                  <Link to="/flows">Go to flows</Link>
                </Button>
              }
            >
              Ask a manager of a project, or an administrator, to add your account {me.email}. Flows
              that were shared with you directly are in the list of flows.
            </EmptyState>
          ) : (
            <ProjectTable projects={items} />
          )
        }
      </QueryPanel>
      {isCreating && (
        <CreateDialog
          title="New project"
          description="You become its manager. Then assign the services that its flows may use, and add people."
          submitLabel="Create project"
          placeholder="Payments"
          create={async (values) => {
            const project = await projectsApi.create(values);
            await refreshProjects(queryClient);
            await navigate({
              to: '/projects/$projectId',
              params: { projectId: project.id },
              search: { tab: 'services' },
            });
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </Page>
  );
}

function ProjectTable({ projects }: { projects: Project[] }) {
  return (
    <Table
      label="Projects"
      head={
        <>
          <Th>Name</Th>
          <Th>Your access</Th>
          <Th>Flows</Th>
          <Th>Services</Th>
          <Th>People added</Th>
          <Th>Last activity</Th>
        </>
      }
    >
      {projects.map((project) => (
        <Tr key={project.id}>
          <Td className="max-w-md min-w-44">
            <Link
              to="/projects/$projectId"
              params={{ projectId: project.id }}
              className={textLink({ variant: 'title' })}
            >
              {project.name}
            </Link>
            {project.description && (
              <p className="line-clamp-2 break-words text-muted">{project.description}</p>
            )}
          </Td>
          <Td label="Your access">{textFor(ACCESS_LABELS, project.accessLevel)}</Td>
          <Td label="Flows" className="tabular-nums">
            {project.flowCount}
          </Td>
          <Td label="Services" className="tabular-nums">
            {project.serviceCount}
          </Td>
          <Td label="People added" className="tabular-nums">
            {project.memberCount}
          </Td>
          <Td label="Last activity" className="text-muted @2xl:whitespace-nowrap">
            <DateTime at={project.lastActivityAt} />
          </Td>
        </Tr>
      ))}
    </Table>
  );
}
