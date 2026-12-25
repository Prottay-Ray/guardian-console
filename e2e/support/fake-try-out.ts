import type { Page } from '@playwright/test';
import type { FlowGraph, TryRequest, TryStepResult } from '../../src/api/types';

const NOTHING: TryStepResult = {
  outcome: 'NO_STAGE',
  stageKey: null,
  blockedReason: null,
  rule: null,
  matchers: [],
  check: null,
  runAfter: null,
};

/**
 * Answers for guardian-server, which cannot try out a flow yet. It only compares paths, and blocks
 * a stage whose request check is there. Remove it once the pinned server has the endpoints.
 */
export async function fakeTryOut(page: Page, graph: FlowGraph, editRevision: number | null) {
  await page.route('**/api/v1/**/try', async (route) => {
    const attempt = route.request().postDataJSON() as TryRequest;
    await route.fulfill({
      json: { editRevision, steps: attempt.steps.map(({ request }) => tryStep(graph, request)) },
    });
  });
}

function tryStep(graph: FlowGraph, { target }: TryRequest['steps'][number]['request']) {
  const path = target.replace(/\?.*$/, '');
  const stage = graph.stages.find(({ identifier }) =>
    identifier?.requestMatcher?.includes(`request.path == "${path}"`),
  );
  const [closest] = graph.stages;
  if (!stage) {
    const source = closest?.identifier?.requestMatcher ?? '';
    const second = source.indexOf('request.path');
    return {
      ...NOTHING,
      matchers: closest && [
        {
          stageKey: closest.stageKey,
          evaluation: {
            result: 'FALSE',
            parts: [
              { start: 0, end: second - 4, result: 'TRUE', reads: [] },
              {
                start: second,
                end: source.length,
                result: 'FALSE',
                reads: [{ name: 'request.path', value: path }],
              },
            ],
          },
        },
      ],
    };
  }
  const check = stage.validator?.requestValidator;
  if (check) {
    const reads = [
      { name: 'request.body.amount', value: 500 },
      { name: 'context.price', value: 450 },
    ];
    return {
      ...NOTHING,
      outcome: 'BLOCKED',
      stageKey: stage.stageKey,
      blockedReason: 'FLOW_VIOLATION',
      rule: 'REQUEST_CHECK',
      check: {
        result: 'FALSE',
        parts: [{ start: 0, end: check.length, result: 'FALSE', reads }],
      },
    };
  }
  return {
    ...NOTHING,
    outcome: 'DONE',
    stageKey: stage.stageKey,
    runAfter: {
      stageKey: stage.stageKey,
      stageCount: 1,
      storagePolicy: stage.storagePolicy ?? 'CLIENT',
      expiresAfterMs: stage.ttlMs ?? 1_800_000,
      context: { bookingId: 'example' },
      removedFromContext: [],
    },
  };
}
