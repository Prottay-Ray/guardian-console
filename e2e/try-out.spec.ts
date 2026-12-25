import { expect, test, type Page } from '@playwright/test';
import type { FlowGraph } from '../src/api/types';
import { bookingFlow, KEYS } from '../src/test/booking-flow';
import { TestApi, unique } from './support/api';
import { fakeTryOut } from './support/fake-try-out';

const CHECK = 'request.body.amount == context.price';

/** The second stage has a check, which the fake server always fails. */
function checkedFlow(serviceId: number): FlowGraph {
  const graph = bookingFlow();
  return {
    ...graph,
    stages: graph.stages.map((stage) => ({
      ...stage,
      serviceId,
      validator:
        stage.stageKey === KEYS.initiate
          ? {
              delayMinMs: 0,
              delayMaxMs: null,
              repeatMin: 1,
              repeatMax: 1,
              requestValidator: CHECK,
              responseValidator: null,
            }
          : stage.validator,
    })),
  };
}

const panelOf = (page: Page) => page.getByRole('region', { name: 'Try it out' });

test('trying the whole flow marks the stages, and leads to the check that failed', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('try'));
  const graph = checkedFlow(service.id);
  const { session } = await api.createDraft(unique('Try'), graph);
  await fakeTryOut(page, graph, session.editRevision);
  await page.goto(`/editor/${session.id}`);

  await page.getByRole('button', { name: 'Try it out' }).click();
  const panel = panelOf(page);
  await panel.getByRole('button', { name: 'Try the whole flow' }).click();
  await expect(panel.getByRole('heading', { name: 'Create booking is done' })).toBeVisible();
  const canvas = page.getByLabel('Flow canvas');
  await expect(canvas.getByText('Done', { exact: true }).first()).toBeAttached();
  await expect(canvas.getByText('Blocked', { exact: true })).toBeAttached();

  await panel.getByRole('button', { name: /Initiate payment is blocked/ }).click();
  await expect(panel.getByText('context.price is 450')).toBeVisible();
  await panel.getByRole('button', { name: 'Go to this check' }).click();
  const settings = page.getByRole('complementary', { name: 'Settings' });
  await expect(settings.getByLabel('Name', { exact: true })).toHaveValue('Initiate payment');
  await expect(
    settings.locator('[data-field~="validator.requestValidator"]').locator(':focus'),
  ).toBeAttached();

  // The problems take the same place.
  await page
    .getByRole('button', { name: /No problems|problem|warning/ })
    .first()
    .click();
  await expect(panel).toBeHidden();
  await expect(canvas.getByText('Blocked', { exact: true })).toHaveCount(0);
});

test('a finalized version can be tried with pasted commands', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('try'));
  const graph = checkedFlow(service.id);
  const version = await api.createFinalized(unique('Try'), graph);
  await fakeTryOut(page, graph, null);
  await page.goto(`/flows/${version.flowId}/versions/${version.id}`);

  await page.getByRole('button', { name: 'Try it out' }).click();
  const panel = panelOf(page);
  await panel.getByRole('button', { name: 'Paste curl' }).click();
  await page
    .getByLabel('Commands')
    .fill(
      "curl https://shop.test/bookings -H 'Cookie: a=secret' -d a=1\ncurl https://shop.test/booking",
    );
  const sent = page.waitForRequest('**/try');
  await page.getByRole('button', { name: 'Add requests' }).click();
  expect((await sent).postData()).not.toMatch(/secret|shop\.test/);
  await expect(panel.getByRole('heading', { name: 'Create booking is done' })).toBeVisible();
  await expect(panel.getByText(/The values of Cookie were taken out/)).toBeVisible();

  await panel.getByRole('button', { name: /No stage matches/ }).click();
  await expect(panel.getByText(/lets this request through unchecked/)).toBeVisible();
  await expect(panel.getByText('request.path is "/booking"')).toBeVisible();
  await panel.getByRole('button', { name: 'Go to its request, Create booking' }).click();
  await expect(
    page
      .getByRole('complementary', { name: 'Details' })
      .getByRole('heading', { name: 'Create booking' }),
  ).toBeVisible();
});
