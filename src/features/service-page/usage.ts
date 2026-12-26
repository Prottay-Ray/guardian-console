import type { Environment, ServiceUser, UsingFlow } from '@/api/types';

/** A flow that uses a service, with the project that it is in. */
export interface UsageRow {
  project: ServiceUser;
  flow: UsingFlow;
  /** Whether it can block requests to the service in some environment. */
  isEnforced: boolean;
}

/** More rows than this are folded, except for those in Enforce. */
const SHOWN = 10;

const settingsInEnforce = (flow: UsingFlow) =>
  flow.settings.filter((it) => it.enforcementMode === 'ENFORCE');

/** What can block requests comes first, and before all others what does it for real users. */
export function usageRows(
  projects: readonly ServiceUser[],
  environments: readonly Environment[],
): UsageRow[] {
  const isProtected = (id: number) => environments.find((it) => it.id === id)?.protected ?? false;
  const rank = ({ flow }: UsageRow) => {
    const enforced = settingsInEnforce(flow);
    return enforced.some((it) => isProtected(it.environmentId)) ? 0 : enforced.length > 0 ? 1 : 2;
  };
  return projects
    .flatMap((project) =>
      project.flows.map((flow) => ({
        project,
        flow,
        isEnforced: settingsInEnforce(flow).length > 0,
      })),
    )
    .toSorted((a, b) => rank(a) - rank(b));
}

/** By name or project, or by the exact ID, because that is what a log says. */
export function matchingRows(rows: readonly UsageRow[], search: string): UsageRow[] {
  const text = search.trim().toLowerCase();
  return rows.filter(
    ({ flow, project }) =>
      String(flow.id) === text ||
      flow.name.toLowerCase().includes(text) ||
      project.name.toLowerCase().includes(text),
  );
}

export const isLong = (rows: readonly UsageRow[]) => rows.length > SHOWN;

/** Every flow in Enforce, and others only as far as the list stays short. */
export const mostImportant = (rows: readonly UsageRow[]) =>
  rows.filter((it, index) => it.isEnforced || index < SHOWN);
