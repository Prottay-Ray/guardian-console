import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TryRequest, TryStepResult } from '@/api/types';
import { background, get, openPage } from '@/test/app';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession, flow, flowVersion } from '@/test/records';
import { api, problem, serverBusy, startMockServer } from '@/test/server';

const server = startMockServer();

const TRY = '/editor-sessions/:id/try';

const NOTHING: TryStepResult = {
  outcome: 'NO_STAGE',
  stageKey: null,
  blockedReason: null,
  rule: null,
  matchers: [],
  lookup: null,
  requestCheck: null,
  responseCheck: null,
  request: { method: 'POST', path: '/', query: {}, headers: {}, body: {}, bodyProblem: null },
  response: null,
  runAfter: null,
  runExpired: false,
  removedFromContext: [],
};

/** Every request that was tried, in the order in which the server got them. */
let tried: TryRequest[];

/** Answers each step in turn with what is given. */
function answer(...results: Partial<TryStepResult>[]) {
  server.use(
    http.post(api(TRY), async ({ request }) => {
      const attempt = (await request.json()) as TryRequest;
      tried.push(attempt);
      return HttpResponse.json({
        editRevision: 1,
        steps: attempt.steps.map((_, index) => ({ ...NOTHING, ...results[index] })),
      });
    }),
  );
}

const graph = bookingFlow();
graph.stages = graph.stages.map((stage) =>
  stage.stageKey === KEYS.initiate
    ? {
        ...stage,
        validator: {
          delayMinMs: 0,
          delayMaxMs: null,
          repeatMin: 1,
          repeatMax: 1,
          requestValidator: 'has(request.body.id) && request.body.amount == context.price',
          responseValidator: null,
        },
      }
    : stage,
);

beforeEach(() => {
  tried = [];
  server.use(...background());
  server.use(
    get('/editor-sessions/:id', editorSession(graph)),
    get('/flows/:id', flow()),
    get('/flows/:id/versions', { items: [flowVersion()], nextCursor: null }),
    get('/flows/:id/versions/:versionId', { version: flowVersion(), graph }),
    http.post(api('/editor-sessions/:id/validate'), () =>
      HttpResponse.json({ valid: true, errors: [], warnings: [] }),
    ),
  );
});

async function openPanel() {
  openPage('/editor/session-1');
  // The first test also waits for the code of the editor, which is loaded when it is needed.
  const open = await screen.findByRole('button', { name: 'Try it out' }, { timeout: 4000 });
  await userEvent.click(open);
  return within(await screen.findByRole('region', { name: 'Try it out' }));
}

it('goes through the whole flow, says why a stage is blocked and leads to its check', async () => {
  answer(
    {
      outcome: 'DONE',
      stageKey: KEYS.create,
      runAfter: {
        stageKey: KEYS.create,
        stageCount: 1,
        storagePolicy: 'CLIENT',
        expiresAfterMs: 300_000,
        context: { price: 450 },
      },
      removedFromContext: ['userId'],
    },
    {
      outcome: 'BLOCKED',
      stageKey: KEYS.initiate,
      blockedReason: 'FLOW_VIOLATION',
      rule: 'REQUEST_CHECK',
      requestCheck: {
        result: 'FALSE',
        parts: [
          { start: 0, end: 20, result: 'TRUE', mixesTextAndNumber: false, reads: [] },
          {
            start: 24,
            end: 60,
            result: 'FALSE',
            mixesTextAndNumber: false,
            reads: [
              { name: 'request.body.amount', value: 500, missing: false, shortened: false },
              { name: 'context.price', value: null, missing: true, shortened: false },
            ],
          },
        ],
      },
    },
  );
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Try the whole flow' }));
  expect(await panel.findByRole('heading', { name: 'Create booking is done' })).toBeVisible();
  await userEvent.click(panel.getByRole('tab', { name: 'Run after it' }));
  expect(panel.getByText('Client-side')).toBeVisible();
  expect(panel.getByText('price: 450')).toBeVisible();
  expect(panel.getByText('userId')).toBeVisible();

  await userEvent.click(panel.getByRole('button', { name: /Initiate payment is blocked/ }));
  expect(
    panel.getByRole('heading', { name: 'Initiate payment is blocked with status 409' }),
  ).toBeVisible();
  expect(panel.getByText('request.body.amount is 500')).toBeVisible();
  expect(panel.getByText('missing')).toBeVisible();

  await userEvent.click(panel.getByRole('button', { name: 'Go to this check' }));
  // The inspector opens at the stage, with the form of the check.
  const settings = within(screen.getByRole('complementary', { name: 'Settings' }));
  expect(await settings.findByDisplayValue('Initiate payment')).toBeVisible();
});

it('warns when no stage matches, and shows which part of the closest one did not', async () => {
  answer({
    matchers: [
      {
        stageKey: KEYS.initiate,
        evaluation: {
          result: 'FALSE',
          parts: [
            { start: 0, end: 24, result: 'TRUE', mixesTextAndNumber: false, reads: [] },
            {
              start: 28,
              end: 57,
              result: 'FALSE',
              mixesTextAndNumber: false,
              reads: [
                { name: 'request.path', value: '/payment', missing: false, shortened: false },
              ],
            },
          ],
        },
      },
    ],
  });
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
  expect(await panel.findByRole('heading', { name: 'No stage matches' })).toBeVisible();
  expect(panel.getByText(/lets this request through unchecked/)).toBeVisible();
  expect(panel.getByRole('heading', { name: 'Why not Initiate payment?' })).toBeVisible();
  expect(panel.getByText('request.path is "/payment"')).toBeVisible();
  await userEvent.click(panel.getByRole('button', { name: 'Go to its request, Initiate payment' }));
  const settings = within(screen.getByRole('complementary', { name: 'Settings' }));
  expect(await settings.findByDisplayValue('Initiate payment')).toBeVisible();
});

it('says when a run was over, and when a body cannot be read', async () => {
  const response = { statusCode: 200, headers: {}, body: null, bodyProblem: 'UNSUPPORTED_TYPE' };
  answer(
    { outcome: 'BLOCKED', rule: 'RUN', blockedReason: 'FLOW_RUN_NOT_FOUND', runExpired: true },
    {
      outcome: 'NOT_DONE',
      rule: 'RESPONSE_CHECK',
      response: response as TryStepResult['response'],
    },
  );
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
  expect(await panel.findByText('The time of the run was over before this request.')).toBeVisible();
  await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
  expect(await panel.findByText(/Guardian cannot read the body of the response/)).toBeVisible();
});

it('says that a text and a number never fit, and shows which is which', async () => {
  answer({
    outcome: 'BLOCKED',
    stageKey: KEYS.initiate,
    blockedReason: 'FLOW_VIOLATION',
    rule: 'REQUEST_CHECK',
    requestCheck: {
      result: 'FALSE',
      parts: [
        {
          start: 0,
          end: 20,
          result: 'FALSE',
          mixesTextAndNumber: true,
          reads: [
            { name: 'request.segments[1]', value: '7', missing: false, shortened: false },
            { name: 'context.tripId', value: 7, missing: false, shortened: false },
          ],
        },
      ],
    },
  });
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Try the whole flow' }));
  expect(await panel.findByText(/^One is a text and the other one a number/)).toBeVisible();
  expect(panel.getByText('request.segments[1] is "7"')).toBeVisible();
  expect(panel.getByText('context.tripId is 7')).toBeVisible();
});

it('says that another flow could allow a request, when this one shares its requests', async () => {
  server.use(get('/editor-sessions/:id', editorSession({ ...graph, sharesRequests: true })));
  answer({
    outcome: 'BLOCKED',
    stageKey: KEYS.initiate,
    blockedReason: 'FLOW_RUN_NOT_FOUND',
    rule: 'RUN',
  });
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Try the whole flow' }));
  expect(await panel.findByText(/another flow of the project could still allow/)).toBeVisible();
});

it('says that a path with dots cannot be read', async () => {
  answer({
    outcome: 'BLOCKED',
    rule: 'MATCHER',
    blockedReason: 'FLOW_VIOLATION',
    request: { ...NOTHING.request, path: null },
  });
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
  expect(await panel.findByText(/does not read a path with “.” or “..” in it/)).toBeVisible();
});

describe('a lookup', () => {
  const values = (name: string, value: unknown) => ({
    groups: [{ name, values: [value] }],
    problem: null,
    reads: [],
  });

  it('shows what a webhook looked for, and why no run has it', async () => {
    answer({
      outcome: 'BLOCKED',
      stageKey: KEYS.verify,
      rule: 'RUN',
      blockedReason: 'FLOW_RUN_NOT_FOUND',
      lookup: {
        result: 'NO_RUN',
        searches: [{ stageKey: KEYS.verify, values: values('payment', 5) }],
        runs: [
          { stageKey: KEYS.process, ofBrowser: true, found: false, values: values('payment', '5') },
          {
            stageKey: KEYS.create,
            ofBrowser: false,
            found: false,
            values: { groups: [], problem: 'IN_COOKIE', reads: [] },
          },
        ],
      },
    });
    const panel = await openPanel();
    await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
    expect(await panel.findByText('No run has the values of this request.')).toBeVisible();
    expect(panel.getByText('payment: 5')).toBeVisible();
    expect(panel.getByText('payment: "5"')).toBeVisible();
    expect(panel.getByText(/At Process payment, the run of the client/)).toBeVisible();
    expect(panel.getByText(/the number 5, and in the run the text "5"/)).toBeVisible();
    expect(panel.getByText(/kept client-side/)).toBeVisible();
    await userEvent.click(panel.getByRole('button', { name: 'Go to the lookup, Verify payment' }));
    const settings = within(screen.getByRole('complementary', { name: 'Settings' }));
    expect(await settings.findByDisplayValue('Verify payment')).toBeVisible();
  });

  it('says which value was missing', async () => {
    const read = { name: 'request.body.paymentId', value: null, missing: true, shortened: false };
    answer({
      outcome: 'BLOCKED',
      stageKey: KEYS.verify,
      rule: 'RUN',
      blockedReason: 'FLOW_RUN_NOT_FOUND',
      lookup: {
        result: 'NO_VALUES',
        searches: [
          {
            stageKey: KEYS.verify,
            values: { groups: [], problem: 'EXPRESSION_FAILED', reads: [read] },
          },
        ],
        runs: [],
      },
    });
    const panel = await openPanel();
    await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
    expect(await panel.findByText(/There was nothing to look up/)).toBeVisible();
    expect(panel.getByText(/request.body.paymentId is/)).toHaveTextContent(/missing/);
  });

  it('says the real reason, and what the sender gets instead', async () => {
    const found = { ofBrowser: true, found: true, values: values('payment', 'p1') };
    answer({
      outcome: 'BLOCKED',
      stageKey: KEYS.verify,
      rule: 'ORDER',
      blockedReason: 'FLOW_RUN_NOT_FOUND',
      lookup: {
        result: 'FOUND',
        searches: [{ stageKey: KEYS.verify, values: values('payment', 'p1') }],
        runs: [{ stageKey: KEYS.initiate, ...found }],
      },
    });
    const panel = await openPanel();
    await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
    const reason = await panel.findByText(/The run is at a stage that does not lead here/);
    expect(reason).toHaveTextContent(/The sender only learns that no run was found/);
  });

  it('explains a webhook at a stage that needs the run of the client', async () => {
    answer({
      outcome: 'BLOCKED',
      stageKey: KEYS.complete,
      rule: 'RUN',
      blockedReason: 'FLOW_RUN_NOT_FOUND',
    });
    const panel = await openPanel();
    await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
    await userEvent.click(await panel.findByRole('checkbox', { name: /Sent by the client/ }));
    expect(await panel.findByText(/For a webhook, let the stage look up the run/)).toBeVisible();
    expect(panel.getByText('from another system')).toBeVisible();
    await waitFor(() => expect(tried.at(-1)?.steps[0]?.sendsCookie).toBe(false));
    expect(panel.getByRole('button', { name: 'Go to this setting' })).toBeVisible();
  });
});

it('shows results that only a newer server knows', async () => {
  answer(
    {
      outcome: 'POSTPONED_BY_LIMIT' as never,
      stageKey: KEYS.initiate,
      rule: 'RATE_LIMIT' as never,
    },
    {
      outcome: 'BLOCKED',
      stageKey: KEYS.initiate,
      rule: 'RATE_LIMIT' as never,
      blockedReason: 'TOO_MANY_RUNS' as never,
      lookup: {
        result: 'SOMETHING_ELSE' as never,
        searches: [
          {
            stageKey: KEYS.verify,
            values: { groups: [], problem: 'TOO_LONG_TO_READ' as never, reads: [] },
          },
        ],
        runs: [],
      },
    },
  );
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
  expect(await panel.findByRole('heading', { name: /Postponed by limit/ })).toBeVisible();
  await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
  expect(await panel.findByRole('heading', { name: 'Initiate payment is blocked' })).toBeVisible();
  expect(panel.getByText(/The rule that decided is “Rate limit”/)).toBeVisible();
  expect(panel.getByText('Too long to read')).toBeVisible();
});

it('shows a problem of a flow that only a newer server knows, in its words', async () => {
  const issue = {
    code: 'TOO_MANY_STAGES_IN_A_ROW',
    message: 'This flow has too many stages in a row.',
    stageKey: null,
    field: null,
  };
  server.use(
    http.post(api('/editor-sessions/:id/validate'), () =>
      HttpResponse.json({ valid: false, errors: [issue], warnings: [] }),
    ),
  );
  openPage('/editor/session-1');
  await userEvent.click(await screen.findByRole('button', { name: /1 problem/ }));
  const problems = within(screen.getByRole('region', { name: 'Problems' }));
  expect(problems.getByText(/too many stages in a row/)).toBeVisible();
});

it('keeps an error in the panel, so that the flow stays on the screen', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  answer({ request: undefined });
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
  expect(await screen.findByText(/The result cannot be shown/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Initiate payment' })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Start over' }));
  expect(await screen.findByRole('button', { name: 'Try the whole flow' })).toBeVisible();
});

it('never sends the secrets of a pasted command', async () => {
  answer();
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Paste curl' }));
  const dialog = within(await screen.findByRole('dialog'));
  await userEvent.click(dialog.getByRole('button', { name: 'Add requests' }));
  expect(dialog.getByText('There is no curl command in this text.')).toBeVisible();
  await userEvent.click(dialog.getByLabelText('Commands'));
  await userEvent.paste(
    `curl https://shop.test/payments -H 'Authorization: Bearer s3cret' --json '{}'`,
  );
  await userEvent.click(dialog.getByRole('button', { name: 'Add requests' }));
  expect(await panel.findByText(/The values of Authorization were taken out/)).toBeVisible();
  await waitFor(() => expect(tried).toHaveLength(1));
  expect(tried[0]?.steps[0]?.request).toMatchObject({ method: 'POST', target: '/payments' });
  expect(JSON.stringify(tried)).not.toMatch(/s3cret|shop\.test/);
});

it('tries again when a request changes, with a run that begins in the middle', async () => {
  answer();
  const panel = await openPanel();
  await userEvent.click(screen.getByRole('button', { name: 'Initiate payment' }));
  await userEvent.click(panel.getByRole('button', { name: 'Try only Initiate payment' }));
  await waitFor(() => expect(tried).toHaveLength(1));
  expect(tried[0]?.startAfter?.stageKey).toBe(KEYS.create);
  await userEvent.click(panel.getByRole('button', { name: /Begins after Create booking/ }));
  const price = panel.getByLabelText('Name 1');
  expect(price).toHaveValue('price');
  await userEvent.clear(panel.getByLabelText('Value 1'));
  await userEvent.type(panel.getByLabelText('Value 1'), '450');
  await waitFor(() => expect(tried.at(-1)?.startAfter?.context).toMatchObject({ price: 450 }));
});

it('says so when the server is too old for it', async () => {
  server.use(http.post(api(TRY), () => problem(404, 'NOT_FOUND')));
  const panel = await openPanel();
  await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
  expect(await panel.findByText(/This guardian-server cannot try out a flow/)).toBeVisible();
});

describe('while the server is busy', () => {
  /** Refuses this many calls, and answers the ones after them. */
  function refuse(path: string, count: number, answer: () => Response) {
    let calls = 0;
    server.use(
      http.post(api(path), () => {
        calls += 1;
        return calls > count ? answer() : serverBusy(0.05);
      }),
    );
    return () => calls;
  }

  it('says nothing about a trial that works the second time', async () => {
    const calls = refuse(TRY, 1, () =>
      HttpResponse.json({ editRevision: 1, steps: [{ ...NOTHING, stageKey: null }] }),
    );
    const panel = await openPanel();
    await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
    await waitFor(() => expect(calls()).toBe(2));
    expect(panel.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('offers to try again, and does not call it a mistake', async () => {
    const calls = refuse(TRY, 2, () => HttpResponse.json({ editRevision: 1, steps: [NOTHING] }));
    const panel = await openPanel();
    await userEvent.click(panel.getByRole('button', { name: 'Add a request' }));
    const again = await panel.findByRole('button', { name: 'Try again' });
    expect(panel.getByText('Detail of server busy.')).toBeInTheDocument();
    expect(panel.queryByRole('alert')).not.toBeInTheDocument();
    expect(again).toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(again).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(again);
    await waitFor(() => expect(calls()).toBe(3));
    await waitFor(() => expect(again).not.toBeInTheDocument());
  });

  it('says that the flow is not checked, without calling it a problem', async () => {
    refuse('/editor-sessions/:id/validate', 2, () =>
      HttpResponse.json({ valid: true, errors: [], warnings: [] }),
    );
    openPage('/editor/session-1');
    await userEvent.click(await screen.findByRole('button', { name: 'Not checked' }));
    const problems = within(screen.getByRole('region', { name: 'Problems' }));
    expect(problems.getByText('Detail of server busy.')).toBeInTheDocument();
    const again = problems.getByRole('button', { name: 'Check again' });
    await waitFor(() => expect(again).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(again);
    expect(await problems.findByText(/No problems/)).toBeInTheDocument();
  });

  it('keeps the question about finalizing open, and never repeats it itself', async () => {
    const calls = refuse('/editor-sessions/:id/finalize', 1, () => problem(409, 'CONFLICT'));
    openPage('/editor/session-1');
    await screen.findByRole('button', { name: 'No problems' });
    await userEvent.click(screen.getByRole('button', { name: 'Finalize' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    const finalize = dialog.getByRole('button', { name: 'Finalize' });
    await userEvent.click(finalize);
    expect(await dialog.findByText('Detail of server busy.')).toBeInTheDocument();
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(finalize).not.toHaveAttribute('aria-disabled'));
    expect(calls()).toBe(1);
    await userEvent.click(finalize);
    await waitFor(() => expect(calls()).toBe(2));
  });
});
