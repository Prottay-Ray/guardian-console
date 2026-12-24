import { useQuery } from '@tanstack/react-query';
import type { Service } from '@/api/types';
import { projectServicesQuery } from '@/features/services';
import { useEditorState } from './editor-context';

export const NO_SERVICE_HINT =
  'This project has no active service. A manager of the project can assign one.';

const NONE: Service[] = [];
const onlyActive = (services: Service[]) => services.filter((it) => it.status === 'ACTIVE');

function useProjectServicesQuery() {
  return projectServicesQuery(useEditorState((state) => state.projectId));
}

/** The services that the project of the flow may use. */
export function useProjectServices() {
  return useQuery(useProjectServicesQuery());
}

/** Those that new stages can belong to. The same list as long as they do not change. */
export function useActiveServices(): Service[] {
  return useQuery({ ...useProjectServicesQuery(), select: onlyActive }).data ?? NONE;
}
