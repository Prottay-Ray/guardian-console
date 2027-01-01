import type { Choosable } from './reach';

export type ChoosableFlow = Choosable['flows'][number];

/** A project with the flows of it that the person can reach. */
export interface ReachGroup {
  id: number;
  name: string;
  /** Whether the project itself can be chosen. Otherwise the person only has single flows of it. */
  isWhole: boolean;
  flows: ChoosableFlow[];
}

/** What a search leaves of a group. */
export interface FoundGroup {
  group: ReachGroup;
  /** Every flow when only the name of the project matches. */
  flows: ChoosableFlow[];
  /** Whether flows match, so that the group has to open to show why it is there. */
  hasMatchingFlows: boolean;
}

/** Flow 9 comes before flow 10. */
const names = new Intl.Collator('en', { numeric: true });
const byName = (a: { name: string }, b: { name: string }) => names.compare(a.name, b.name);

/** Whole projects first, and then those of which the person only has single flows. */
export function reachGroups({ projects, flows }: Choosable): ReachGroup[] {
  const groups = new Map<number, ReachGroup>(
    projects.map(({ id, name }) => [id, { id, name, isWhole: true, flows: [] }]),
  );
  for (const flow of flows) {
    const { id, name } = flow.project;
    const group = groups.get(id) ?? { id, name, isWhole: false, flows: [] };
    group.flows.push(flow);
    groups.set(id, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, flows: group.flows.toSorted(byName) }))
    .toSorted((a, b) => Number(b.isWhole) - Number(a.isWhole) || byName(a, b));
}

/** One search finds a project by its name, and by the names of its flows. */
export function findGroups(groups: readonly ReachGroup[], search: string): FoundGroup[] {
  const wanted = search.trim().toLowerCase();
  const matches = ({ name }: { name: string }) => name.toLowerCase().includes(wanted);
  return groups.flatMap((group): FoundGroup[] => {
    const matching = wanted === '' ? [] : group.flows.filter(matches);
    if (matching.length > 0) {
      return [{ group, flows: matching, hasMatchingFlows: true }];
    }
    return matches(group) ? [{ group, flows: group.flows, hasMatchingFlows: false }] : [];
  });
}
