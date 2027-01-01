import { describe, expect, it } from 'vitest';
import {
  firstReach,
  reachProblem,
  reachRequest,
  stillThere,
  withProject,
  type Choosable,
  type Reach,
} from './reach';

const PAYMENTS = { id: 1, name: 'Payments' };
const HOTELS = { id: 2, name: 'Hotels' };
const flowIn = (project: typeof PAYMENTS, id: number): Choosable['flows'][number] => ({
  id,
  name: `Flow ${id}`,
  project,
  status: 'ACTIVE',
});
const reach = (changes: Partial<Reach> = {}): Reach => ({
  allFlows: false,
  projectIds: [],
  flowIds: [],
  ...changes,
});

describe('what a new token begins with', () => {
  it.each<[string, Choosable, Reach]>([
    [
      'the only project',
      { projects: [PAYMENTS], flows: [flowIn(PAYMENTS, 5)] },
      reach({ projectIds: [1] }),
    ],
    ['the only flow', { projects: [], flows: [flowIn(HOTELS, 5)] }, reach({ flowIds: [5] })],
    ['nothing with two projects', { projects: [PAYMENTS, HOTELS], flows: [] }, reach()],
    [
      'nothing with a flow elsewhere',
      { projects: [PAYMENTS], flows: [flowIn(HOTELS, 5)] },
      reach(),
    ],
    [
      'nothing with two flows',
      { projects: [], flows: [flowIn(HOTELS, 5), flowIn(HOTELS, 6)] },
      reach(),
    ],
    // Never everything, although there is nothing else to choose.
    ['nothing without any access', { projects: [], flows: [] }, reach()],
  ])('is %s', (_, choosable, expected) => {
    expect(firstReach(choosable)).toEqual(expected);
  });
});

describe('what the server gets', () => {
  it('leaves out a list that is empty, because the server refuses it', () => {
    expect(reachRequest(reach({ projectIds: [1] }))).toEqual({ projectIds: [1] });
    expect(reachRequest(reach({ flowIds: [5] }))).toEqual({ flowIds: [5] });
    expect(reachRequest(reach({ projectIds: [1], flowIds: [5] }))).toEqual({
      projectIds: [1],
      flowIds: [5],
    });
  });

  it('is everything only when the person chose that', () => {
    expect(reachRequest(reach({ allFlows: true, projectIds: [1], flowIds: [5] }))).toEqual({});
    expect(reachRequest(reach())).toBeNull();
  });

  it('never becomes everything when all that was chosen has been deleted', () => {
    const left = stillThere(reach({ projectIds: [1], flowIds: [5] }), {
      projects: [HOTELS],
      flows: [],
    });
    expect(left).toEqual(reach());
    expect(reachRequest(left)).toBeNull();
  });

  it('has at most 100 of each', () => {
    const hundred = Array.from({ length: 100 }, (_, index) => index);
    expect(reachProblem(reach({ projectIds: hundred, flowIds: hundred }))).toBeNull();
    expect(reachProblem(reach({ projectIds: [...hundred, 100] }))).toMatch(/at most 100 projects/);
    expect(reachProblem(reach({ flowIds: [...hundred, 100] }))).toMatch(/at most 100 single flows/);
  });
});

it('a whole project replaces the flows of it that were chosen one by one', () => {
  const choosable = {
    projects: [PAYMENTS, HOTELS],
    flows: [flowIn(PAYMENTS, 5), flowIn(HOTELS, 6)],
  };
  expect(withProject(reach({ flowIds: [5, 6] }), 1, choosable)).toEqual(
    reach({ projectIds: [1], flowIds: [6] }),
  );
});
