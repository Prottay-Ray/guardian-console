import { Link } from '@tanstack/react-router';
import type { Flow } from '@/api/types';
import { textLink } from '@/components/ui/text-link';
import { useVisibleProject } from '@/features/projects';

/** The project of a flow. It is only a link when the user can open it. */
export function ProjectName({ project }: Pick<Flow, 'project'>) {
  const canOpen = useVisibleProject(project.id) !== undefined;
  return canOpen ? (
    <Link
      to="/projects/$projectId"
      params={{ projectId: project.id }}
      className={textLink({ variant: 'plain' })}
    >
      {project.name}
    </Link>
  ) : (
    project.name
  );
}
