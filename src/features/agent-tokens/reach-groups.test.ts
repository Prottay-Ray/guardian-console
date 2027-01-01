import { describe, expect, it } from 'vitest';
import type { Choosable } from './reach';
import { findGroups, reachGroups } from './reach-groups';

const PAYMENTS = { id: 1, name: 'Payments' };
const HOTELS = { id: 2, name: 'Hotels' };
const flow = (id: number, name: string, project: typeof PAYMENTS): Choosable['flows'][number] => ({
  id,
  name,
  project,
  status: 'ACTIVE',
});
const choosable: Choosable = {
  projects: [PAYMENTS, { id: 3, name: 'Empty' }],
  flows: [
    flow(12, 'Pay 10', PAYMENTS),
    flow(11, 'Pay 9', PAYMENTS),
    flow(13, 'Refund', PAYMENTS),
    flow(14, 'Hotel booking', HOTELS),
  ],
};
const groups = reachGroups(choosable);
const found = (search: string) =>
  findGroups(groups, search).map(({ group, flows, hasMatchingFlows }) => [
    group.name,
    flows.map(({ name }) => name),
    hasMatchingFlows,
  ]);

describe('flows below their projects', () => {
  it('begin with the whole projects, and then have those with single flows only', () => {
    expect(groups.map(({ name, isWhole }) => [name, isWhole])).toEqual([
      ['Empty', true],
      ['Payments', true],
      ['Hotels', false],
    ]);
    expect(groups[1]?.flows.map(({ name }) => name)).toEqual(['Pay 9', 'Pay 10', 'Refund']);
  });

  it.each([
    // A flow opens its project, and only those that match show.
    ['refund', [['Payments', ['Refund'], true]]],
    // A project shows with everything in it.
    ['empty', [['Empty', [], false]]],
    [' HOTELS ', [['Hotels', ['Hotel booking'], false]]],
    ['nowhere', []],
  ])('are found with one search for "%s"', (search, expected) => {
    expect(found(search)).toEqual(expected);
  });

  it('stay quick with 200 projects and 2,000 flows', () => {
    const projects = Array.from({ length: 200 }, (_, id) => ({ id, name: `Project ${id}` }));
    const flows = projects.flatMap((project) =>
      Array.from({ length: 10 }, (_, index) =>
        flow(project.id * 10 + index, `Flow ${project.id}-${index}`, project),
      ),
    );
    const many = reachGroups({ projects, flows });
    expect(many).toHaveLength(200);
    expect(findGroups(many, 'flow 173-4')).toMatchObject([
      { group: { name: 'Project 173' }, flows: [{ name: 'Flow 173-4' }] },
    ]);
  });
});
