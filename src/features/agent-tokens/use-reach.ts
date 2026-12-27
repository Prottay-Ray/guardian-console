import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { allFlowsQuery, refreshFlows } from '@/features/flows';
import { projectsQuery, refreshProjects } from '@/features/projects';
import { firstReach, stillThere, type Choosable, type Reach } from './reach';

/** What the person can choose from, and what they chose. */
export interface ReachChoiceState {
  choosable: Choosable;
  reach: Reach;
  onChange: (reach: Reach) => void;
}

export function useReach() {
  const queryClient = useQueryClient();
  const projects = useQuery(projectsQuery);
  const flows = useQuery(allFlowsQuery);
  const [chosen, setChosen] = useState<Reach | null>(null);
  const choosable = projects.data && flows.data && { projects: projects.data, flows: flows.data };
  const choice: ReachChoiceState | null = choosable
    ? {
        choosable,
        reach: chosen ? stillThere(chosen, choosable) : firstReach(choosable),
        onChange: setChosen,
      }
    : null;
  return {
    /** `null` until everything is loaded. */
    choice,
    failed: [projects, flows].find((it) => it.isLoadingError),
    /** Call this when the server did not find something that was chosen. */
    reload: () => Promise.all([refreshProjects(queryClient), refreshFlows(queryClient)]),
  };
}

/** The request to connect a program can also be what the server did not find. Then the page says so. */
export const CHOICE_IS_GONE =
  'Something that you chose was deleted, or you lost access to it. Look at your choice again.';
