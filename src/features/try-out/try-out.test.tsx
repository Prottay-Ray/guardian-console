import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import type { TryRequest, TryStepResult } from '@/api/types';
import { background, get, openPage } from '@/test/app';
import { bookingFlow, KEYS } from '@/test/booking-flow';
import { editorSession, flow, flowVersion } from '@/test/records';
import { api, problem, startMockServer } from '@/test/server';

const server = startMockServer();

const TRY = '/editor-sessions/:id/try';

const NOTHING: TryStepResult = {
  outcome: 'NO_STAGE',
  stageKey: null,
  blockedReason: null,
  rule: null,
  matchers: [],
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
          { start: 0, end: 20, result: 'TRUE', reads: [] },
          {
            start: 24,
            end: 60,
            result: 'FALSE',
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
  expect(panel.getByText('Browser cookie')).toBeVisible();
  expect(panel.getByText('price: 450')).toBeVisible();
  expect(panel.getByText('userId')).toBeVisible();

  await userEvent.click(panel.getByRole('button', { name: /Initiate payment is blocked/ }));
  expect(
    panel.getByRole('heading', { name: 'Initiate payment is blocked: 409 FLOW_VIOLATION' }),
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
            { start: 0, end: 24, result: 'TRUE', reads: [] },
            {
              start: 28,
              end: 57,
              result: 'FALSE',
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
  expect(await panel.findByText(/Guardian cannot read the body of the answer/)).toBeVisible();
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
