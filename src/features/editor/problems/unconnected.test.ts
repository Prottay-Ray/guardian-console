import { describe, expect, it } from 'vitest';
import type { FlowGraph, IssueCode, Stage } from '@/api/types';
import { connect, problemText, withIdentifier, withValidator } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { sortIssues } from './issues';

type Problem = [code: IssueCode, field: string | null, stageKey: string | null];

const POLICY = 'identifier.resolutionPolicy';
const { create, initiate, process } = KEYS;

/** Stages as somebody has just added them, without connectors. */
function added(...keys: string[]): FlowGraph {
  const flow = bookingFlow();
  const bare = (stage: Stage): Stage => ({
    ...stage,
    storagePolicy: null,
    ttlMs: null,
    identifier: null,
    validator: null,
  });
  const empty = {
    ...flow,
    connectors: [],
    stages: keys.flatMap((key) => flow.stages.filter((it) => it.stageKey === key).map(bare)),
  };
  const requestMatcher = 'request.path == "/orders"';
  return {
    ...empty,
    stages: empty.stages.map((it) => withIdentifier(empty, it, { requestMatcher })),
  };
}

/** What is left of these problems, once somebody has left the stage. */
const left = (graph: FlowGraph, ...problems: Problem[]) =>
  sortIssues(
    {
      valid: false,
      errors: problems.map(([code, field, stageKey]) => ({ code, field, stageKey, message: '' })),
      warnings: [],
    },
    [],
    graph,
  ).errors;
const codes = (graph: FlowGraph, ...problems: Problem[]) =>
  left(graph, ...problems).map((it) => it.code);

describe('a flow that is not connected yet', () => {
  it('needs only a next stage when it has one', () => {
    const graph = added(create);
    const problems = left(
      graph,
      ['START_COUNT', 'connectors', null],
      ['NO_END', 'connectors', null],
      ['REQUIRED', 'storagePolicy', create],
      ['REQUIRED', 'ttlMs', create],
      ['INVALID_RESOLUTION', POLICY, create],
    );
    expect(problems.map((it) => problemText(it, graph, 'error'))).toEqual([
      'Add the next stage. A flow has at least two, one after the other',
    ]);
  });

  it('believes no answer about the first stage from before the next one', () => {
    const graph = connect(added(create, initiate), create, initiate);
    expect(codes(graph, ['INVALID_RESOLUTION', POLICY, create])).toEqual([]);
  });

  it('does not say which stage is the first while another one could be', () => {
    // The second and the third are connected before the first one is.
    const graph = connect(added(create, initiate, process), initiate, process);
    expect(
      codes(
        graph,
        ['INVALID_RESOLUTION', POLICY, create],
        ['INVALID_RESOLUTION', POLICY, initiate],
      ),
    ).toEqual([]);
    const withTime = {
      ...graph,
      stages: graph.stages.map((it) => withValidator(it, { delayMinMs: 60_000 })),
    };
    expect(codes(withTime, ['INVALID_TIMING', 'validator.delayMinMs', initiate])).toEqual([]);
  });

  it('says once that a stage is on its own', () => {
    const graph = connect(added(create, initiate, process), create, initiate);
    const problems = left(
      graph,
      ['UNREACHABLE', 'connectors', process],
      ['NO_PATH_TO_END', 'connectors', process],
    );
    expect(problems.map((it) => problemText(it, graph, 'error'))).toEqual([
      'This stage is not connected yet. Connect it to the others, or remove it',
    ]);
  });
});

it('keeps the same problems in a flow that is connected', () => {
  const flow = bookingFlow();
  const wrong = (key: string, resolutionPolicy: 'INITIALIZE' | 'COOKIE_ONLY') => ({
    ...flow,
    stages: flow.stages.map((it) =>
      it.stageKey === key ? withIdentifier(flow, it, { resolutionPolicy }) : it,
    ),
  });
  const about = (key: string): Problem => ['INVALID_RESOLUTION', POLICY, key];
  expect(codes(wrong(create, 'COOKIE_ONLY'), about(create))).toHaveLength(1);
  expect(codes(wrong(initiate, 'INITIALIZE'), about(initiate))).toHaveLength(1);
  const others: Problem[] = [
    ['REQUIRED', 'ttlMs', create],
    ['NO_END', 'connectors', null],
    ['INVALID_TIMING', 'validator.delayMinMs', create],
  ];
  expect(codes(flow, ...others)).toHaveLength(3);
});
