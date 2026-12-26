import { expect, it } from 'vitest';
import type { FlowGraph, Stage } from '@/api/types';
import { validatorOf } from '@/features/flow-graph';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { exampleStep, onlyStage, wholeFlow } from './examples';
import { titleOf, toRequest } from './steps';

function withStage(stageKey: string, change: (stage: Stage) => Partial<Stage>): FlowGraph {
  const graph = bookingFlow();
  return {
    ...graph,
    stages: graph.stages.map((stage) =>
      stage.stageKey === stageKey ? { ...stage, ...change(stage) } : stage,
    ),
  };
}

const stageIn = (graph: FlowGraph, stageKey: string) => {
  const stage = graph.stages.find((it) => it.stageKey === stageKey);
  if (!stage) {
    throw new Error('No such stage');
  }
  return stage;
};

it('goes through the whole flow, in the shortest time and with values that agree', () => {
  const graph = withStage(KEYS.initiate, (stage) => ({
    validator: {
      ...validatorOf(stage),
      delayMinMs: 5000,
      requestValidator: 'request.body.bookingId == context.bookingId && request.body.amount >= 10',
    },
  }));
  const attempt = wholeFlow(graph);
  expect(attempt.steps.map(titleOf)).toEqual([
    'POST /bookings',
    'POST /payments',
    'POST /payments/process',
    'POST /payments/verify',
    'POST /bookings/complete',
  ]);
  const { steps } = toRequest(attempt);
  expect(steps.map(({ afterMs }) => afterMs)).toEqual([0, 5000, 0, 0, 0]);
  expect(steps[0]?.stores).toMatchObject({ bookingId: 'example' });
  expect(JSON.parse(steps[1]?.request.body ?? '')).toEqual({ bookingId: 'example', amount: 10 });
});

it('begins in the middle for one stage, with the values that it reads', () => {
  const graph = withStage(KEYS.complete, (stage) => ({
    validator: {
      ...validatorOf(stage),
      requestValidator:
        'context.paymentId == request.body.payment.id && context.note != "context.x"',
    },
  }));
  const attempt = onlyStage(graph, stageIn(graph, KEYS.complete));
  expect(toRequest(attempt).startAfter).toEqual({
    stageKey: KEYS.verify,
    context: { paymentId: 'example', note: 'example' },
  });
  expect(attempt.steps.map(titleOf)).toEqual(['POST /bookings/complete']);
  expect(JSON.parse(attempt.steps[0]?.body ?? '')).toEqual({ payment: { id: 'example' } });
});

it('begins with the first stage itself', () => {
  const graph = bookingFlow();
  expect(onlyStage(graph, stageIn(graph, KEYS.create)).startAfter).toBeNull();
});

it('gives a webhook the values that find the run, and does not let the client send it', () => {
  const { steps } = toRequest(wholeFlow(bookingFlow()));
  expect(steps.map(({ sendsCookie }) => sendsCookie)).toEqual([true, true, false, false, true]);
  // Where the run becomes findable by it, because a stage before could drop it again.
  expect(steps[1]?.stores).toEqual({ bookingId: 'example', userId: 'example' });
  expect(steps[2]?.stores).toEqual({ paymentId: 'example' });
  expect(JSON.parse(steps[2]?.request.body ?? '')).toEqual({
    bookingId: 'example',
    userId: 'example',
  });
  const graph = bookingFlow();
  expect(toRequest(onlyStage(graph, stageIn(graph, KEYS.verify)))).toMatchObject({
    startAfter: { stageKey: KEYS.process, context: { paymentId: 'example' } },
    steps: [{ sendsCookie: false }],
  });
});

it('writes what a lookup reads from the query and the headers', () => {
  const graph = withStage(KEYS.verify, ({ identifier }) => ({
    identifier: identifier && {
      ...identifier,
      lookupParams: '{"payment": [request.query.id, request.headers["x-user"]]}',
    },
  }));
  expect(exampleStep(stageIn(graph, KEYS.verify))).toMatchObject({
    target: '/payments/verify?id=example',
    headers: 'x-user: example',
  });
});

it('writes a request that has what the matcher asks for', () => {
  const matcher =
    'request.method == "PUT" && request.path.matches("^/bookings/[^/]+$") && ' +
    '"type" in request.query && request.query["type"] == "gift card" && ' +
    '"x-channel" in request.headers && has(request.body.amount) && request.body.amount == 5';
  const graph = withStage(KEYS.create, ({ identifier }) => ({
    identifier: identifier && { ...identifier, requestMatcher: matcher },
  }));
  expect(exampleStep(stageIn(graph, KEYS.create))).toMatchObject({
    method: 'PUT',
    target: '/bookings/example?type=gift%20card',
    headers: 'Content-Type: application/json\nx-channel: example',
    body: JSON.stringify({ amount: 5 }, null, 2),
  });
});

it('has nothing to go through without a start', () => {
  expect(wholeFlow({ ...bookingFlow(), stages: [], connectors: [] }).steps).toEqual([]);
});
