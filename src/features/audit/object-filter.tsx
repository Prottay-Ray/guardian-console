import { useQuery } from '@tanstack/react-query';
import { TextButton } from '@/components/ui/text-link';
import { flowQuery } from '@/features/flows';
import { projectsQuery } from '@/features/projects';
import { servicesQuery } from '@/features/services';
import type { AuditSearch } from './audit-search';

/** Says that the list is only about one thing. Its page leads here, so there is no field to choose it. */
export function ObjectFilter({ search, onClear }: { search: AuditSearch; onClear: () => void }) {
  const { flow, service, project } = search;
  const flowName = useQuery({ ...flowQuery(flow ?? 0), enabled: flow !== undefined }).data?.name;
  const services = useQuery({ ...servicesQuery, enabled: service !== undefined }).data;
  const projects = useQuery({ ...projectsQuery, enabled: project !== undefined }).data;
  const about =
    flow !== undefined
      ? `the flow ${flowName ?? flow}`
      : service !== undefined
        ? `the service ${services?.find((it) => it.id === service)?.name ?? service}`
        : project !== undefined
          ? `the project ${projects?.find((it) => it.id === project)?.name ?? project}, without its flows`
          : null;
  return (
    about !== null && (
      <p>
        Only entries about {about}. <TextButton onClick={onClear}>Show all</TextButton>
      </p>
    )
  );
}
