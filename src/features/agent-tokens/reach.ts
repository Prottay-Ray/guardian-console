import { MAX_CHOSEN_PER_AGENT_TOKEN } from '@/api/limits';
import type { FlowListItem, NewAgentToken, Project } from '@/api/types';

/** Everything that the person could choose from. */
export interface Choosable {
  projects: readonly Pick<Project, 'id' | 'name'>[];
  flows: readonly Pick<FlowListItem, 'id' | 'name' | 'project' | 'status'>[];
}

/** What an agent can reach. Without `allFlows` and without an ID, that is nothing. */
export interface Reach {
  allFlows: boolean;
  projectIds: readonly number[];
  flowIds: readonly number[];
}

/**
 * The least that makes sense: the only thing there is, or nothing yet. Never everything, because that has
 * to be a decision of the person.
 */
export function firstReach({ projects, flows }: Choosable): Reach {
  const [project, ...otherProjects] = projects;
  const [flow, ...otherFlows] = flows;
  const nothing: Reach = { allFlows: false, projectIds: [], flowIds: [] };
  if (project) {
    const isOnly = otherProjects.length === 0 && flows.every((it) => it.project.id === project.id);
    return isOnly ? { ...nothing, projectIds: [project.id] } : nothing;
  }
  return flow && otherFlows.length === 0 ? { ...nothing, flowIds: [flow.id] } : nothing;
}

/** Leaves out what was deleted since, because nobody can see that it is still chosen. */
export function stillThere(reach: Reach, { projects, flows }: Choosable): Reach {
  return {
    ...reach,
    projectIds: reach.projectIds.filter((id) => projects.some((it) => it.id === id)),
    flowIds: reach.flowIds.filter((id) => flows.some((it) => it.id === id)),
  };
}

/** A project brings all its flows, so those that were chosen one by one are not needed any more. */
export function withProject(reach: Reach, projectId: number, { flows }: Choosable): Reach {
  const covered = new Set(flows.filter((it) => it.project.id === projectId).map(({ id }) => id));
  return {
    ...reach,
    projectIds: [...reach.projectIds, projectId],
    flowIds: reach.flowIds.filter((id) => !covered.has(id)),
  };
}

export const withoutProject = (reach: Reach, projectId: number): Reach => ({
  ...reach,
  projectIds: reach.projectIds.filter((id) => id !== projectId),
});

export const withFlow = (reach: Reach, flowId: number): Reach => ({
  ...reach,
  flowIds: [...reach.flowIds, flowId],
});

export const withoutFlow = (reach: Reach, flowId: number): Reach => ({
  ...reach,
  flowIds: reach.flowIds.filter((id) => id !== flowId),
});

/** Why no token can be created with it, or `null`. */
export function reachProblem({ allFlows, projectIds, flowIds }: Reach): string | null {
  if (allFlows) {
    return null;
  }
  if (projectIds.length === 0 && flowIds.length === 0) {
    return 'First choose what it can reach.';
  }
  if (projectIds.length > MAX_CHOSEN_PER_AGENT_TOKEN) {
    return `Choose at most ${MAX_CHOSEN_PER_AGENT_TOKEN} projects.`;
  }
  return flowIds.length > MAX_CHOSEN_PER_AGENT_TOKEN
    ? `Choose at most ${MAX_CHOSEN_PER_AGENT_TOKEN} single flows. A project counts as one.`
    : null;
}

/**
 * What the server gets, or `null` when there is a problem. To the server, a request without both lists
 * means everything, so a choice that somebody cleared must never become one.
 */
export function reachRequest(reach: Reach): Pick<NewAgentToken, 'projectIds' | 'flowIds'> | null {
  if (reachProblem(reach) !== null) {
    return null;
  }
  const { allFlows, projectIds, flowIds } = reach;
  return {
    ...(!allFlows && projectIds.length > 0 && { projectIds: [...projectIds] }),
    ...(!allFlows && flowIds.length > 0 && { flowIds: [...flowIds] }),
  };
}
