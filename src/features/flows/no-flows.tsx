import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { KeyRound, Server, Workflow } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, LoadingRows } from '@/components/ui/states';
import { useIsAdmin, useMe } from '@/features/auth';
import { projectsQuery } from '@/features/projects';
import { servicesQuery } from '@/features/services';

/** What to do next when there is nothing to see. That depends on what the user may do. */
export function NoFlows({ newButtons }: { newButtons: ReactNode }) {
  const me = useMe();
  const isAdmin = useIsAdmin();
  const projects = useQuery(projectsQuery);
  const services = useQuery(servicesQuery);
  if (projects.isPending) {
    return <LoadingRows />;
  }
  if (projects.data?.length === 0) {
    return (
      <EmptyState title="You have no access to a flow yet" icon={KeyRound}>
        Ask a manager of a project, or an administrator, to add your account {me.email}. The flows
        then appear here.
      </EmptyState>
    );
  }
  if (isAdmin && services.data?.length === 0) {
    return (
      <EmptyState
        title="Add a service first"
        icon={Server}
        action={
          <Button variant="primary" asChild>
            <Link to="/services">Go to services</Link>
          </Button>
        }
      >
        Every stage of a flow belongs to a service, so Guardian needs at least one.
      </EmptyState>
    );
  }
  return (
    <EmptyState title="No flows yet" icon={Workflow} action={newButtons}>
      {newButtons
        ? 'Describe a sequence such as booking, payment and confirmation, and Guardian checks that requests follow it.'
        : 'Someone with the access level Editor in one of your projects can add one.'}
    </EmptyState>
  );
}
