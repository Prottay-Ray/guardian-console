import type { TryLookup } from '@/api/types';

interface Group {
  name: string;
  values: unknown[];
}

/** What people miss most often when no run has the values. Null when they are simply others. */
export function lookupHint({ result, searches, runs }: TryLookup): string | null {
  const wanted = searches.flatMap(({ values }) => values.groups);
  const offered = runs.flatMap(({ values }) => values.groups);
  if (result !== 'NO_RUN' || wanted.length === 0 || offered.length === 0) {
    return null;
  }
  const pairs = wanted.flatMap((group) =>
    offered.filter(({ name }) => name === group.name).map((other) => [group, other] as const),
  );
  if (pairs.length === 0) {
    return `The names of the groups have to be the same. The request looks for ${namesOf(wanted)}, and the runs have ${namesOf(offered)}.`;
  }
  const comparable = pairs.filter(([a, b]) => a.values.length === b.values.length);
  if (comparable.length === 0) {
    return 'A group needs the same number of values in the request as in the run.';
  }
  for (const [group, other] of comparable) {
    const at = group.values.findIndex((value, index) =>
      onlyTypeDiffers(value, other.values[index]),
    );
    if (at >= 0) {
      return `In the request it is ${describe(group.values[at])}, and in the run ${describe(other.values[at])}. These are not the same. Store it in the context with the same type.`;
    }
  }
  return null;
}

const namesOf = (groups: Group[]) =>
  [...new Set(groups.map(({ name }) => `“${name}”`))].join(' and ');

const onlyTypeDiffers = (a: unknown, b: unknown) =>
  typeof a !== typeof b && String(a) === String(b);

function describe(value: unknown): string {
  const kind = typeof value === 'boolean' ? 'value' : typeof value === 'number' ? 'number' : 'text';
  return `the ${kind} ${JSON.stringify(value)}`;
}
