import type { Environment, ServiceUser, UsingFlow, UsingSetting } from '@/api/types';

/** A flow that uses a service, with the project that it is in. */
export interface UsageRow {
  project: ServiceUser;
  flow: UsingFlow;
  /** In Enforce in some environment, also when the service only monitors it there. */
  isEnforced: boolean;
  /** Whether it can block requests to the service in some environment. */
  canBlock: boolean;
}

/** More rows than this are folded, except for those in Enforce. */
const SHOWN = 10;

const isInEnforce = (setting: UsingSetting) => setting.enforcementMode === 'ENFORCE';
const blockingSettings = (flow: UsingFlow) =>
  flow.settings.filter((it) => isInEnforce(it) && !it.monitoredByService);

/** What can block requests comes first, and before all others what does it for real users. */
export function usageRows(
  projects: readonly ServiceUser[],
  environments: readonly Environment[],
): UsageRow[] {
  const isProtected = (id: number) => environments.find((it) => it.id === id)?.protected ?? false;
  const rank = ({ flow, canBlock, isEnforced }: UsageRow) => {
    if (canBlock) {
      return blockingSettings(flow).some((it) => isProtected(it.environmentId)) ? 0 : 1;
    }
    return isEnforced ? 2 : 3;
  };
  return projects
    .flatMap((project) =>
      project.flows.map((flow) => ({
        project,
        flow,
        isEnforced: flow.settings.some(isInEnforce),
        canBlock: blockingSettings(flow).length > 0,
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
