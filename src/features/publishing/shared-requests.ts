import type { EnforcementMode, OtherFlow, PublicationWarning } from '@/api/types';

const REQUEST_IN_OTHER_FLOW = 'REQUEST_IN_OTHER_FLOW';

/** Another flow has a stage with the same request, so both check it. */
export const isSharedRequest = ({ code }: Pick<PublicationWarning, 'code'>) =>
  code === REQUEST_IN_OTHER_FLOW;

export interface SharedRequests {
  /** `null` when the reader may not know which one it is. Then it can also be several. */
  other: OtherFlow | null;
  /** The stages of the flow that is published, in its order. */
  stages: { stageKey: string | null; stageName: string | null; serviceName: string }[];
}

/** One entry for each other flow. Those that block come first. */
export function sharedRequests(warnings: readonly PublicationWarning[]): SharedRequests[] {
  const groups = new Map<number | null, SharedRequests>();
  for (const { otherFlow: other, ...stage } of warnings.filter(isSharedRequest)) {
    const id = other?.id ?? null;
    const group = groups.get(id) ?? { other, stages: [] };
    group.stages.push(stage);
    groups.set(id, group);
  }
  const blocks = ({ other }: SharedRequests) => Number(other?.enforcementMode === 'ENFORCE');
  return [...groups.values()].toSorted((a, b) => blocks(b) - blocks(a));
}

/** What happens to the users of both flows, with the mode that this one gets. */
export function effectOnUsers(mode: EnforcementMode, other: OtherFlow | null): string {
  if (other === null) {
    return mode === 'ENFORCE'
      ? 'Each flow checks the request alone, so users need a run of each. Whoever has no run of this one is blocked, also when another flow allows the request.'
      : 'Each flow checks the request alone. With Enforce, users would need a run of each.';
  }
  const name = `“${other.name}”`;
  if (mode === 'ENFORCE') {
    return other.enforcementMode === 'ENFORCE'
      ? `Each flow checks the request alone, so users need a run of both. ${name} blocks whoever only goes through this flow, and this flow blocks whoever only goes through ${name}.`
      : `${name} blocks nobody, but this flow will block whoever only goes through ${name}.`;
  }
  return other.enforcementMode === 'ENFORCE'
    ? `${name} blocks whoever only goes through this flow. This flow blocks nobody yet. With Enforce, users would need a run of both.`
    : 'Neither of them blocks anybody yet. With Enforce in both, users would need a run of both.';
}
