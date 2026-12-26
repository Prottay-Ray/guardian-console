import { expect, test, type Locator, type Page } from '@playwright/test';
import type { FlowGraph } from '../src/api/types';
import { bookingFlow, KEYS } from '../src/test/booking-flow';
import { flowFor, TestApi, unique } from './support/api';

/** Every stage gets its run from the client, and the payment has to have the price of the booking. */
function checkedFlow(serviceId: number): FlowGraph {
  const graph = bookingFlow();
  return {
    ...graph,
    stages: graph.stages.map((stage) => ({
      ...stage,
      serviceId,
      identifier: stage.identifier && {
        ...stage.identifier,
        resolutionPolicy: stage.stageKey === KEYS.create ? 'INITIALIZE' : 'COOKIE_ONLY',
        lookupParams: null,
        indexParams: null,
      },
      validator:
        stage.stageKey === KEYS.initiate
          ? {
              delayMinMs: 0,
              delayMaxMs: null,
              repeatMin: 1,
              repeatMax: 1,
              requestValidator: 'request.body.amount == context.price',
              responseValidator: null,
            }
          : stage.validator,
    })),
  };
}

/** Waits until so many stages are done, and no mark lies beyond an edge of the canvas. */
async function expectAllInside(canvas: Locator, count: number) {
  const marks = canvas.getByText('Done', { exact: true });
  await expect(marks).toHaveCount(count);
  await expect(async () => {
    const area = await canvas.boundingBox();
    for (const mark of await marks.all()) {
      const box = await mark.boundingBox();
      if (!area || !box) {
        throw new Error('The canvas or a mark is not visible');
      }
      expect(box.x).toBeGreaterThan(area.x);
      expect(box.y).toBeGreaterThan(area.y);
      expect(box.x + box.width).toBeLessThan(area.x + area.width);
      expect(box.y + box.height).toBeLessThan(area.y + area.height);
    }
  }).toPass({ timeout: 7000 });
}

const panelOf = (page: Page) => page.getByRole('region', { name: 'Try it out' });

test('trying the whole flow passes, until a payment has the wrong amount', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('try'));
  const { session } = await api.createDraft(unique('Try'), checkedFlow(service.id));
  await page.goto(`/editor/${session.id}`);

  await page.getByRole('button', { name: 'Try it out' }).click();
  const panel = panelOf(page);
  await panel.getByRole('button', { name: 'Try the whole flow' }).click();
  await expect(panel.getByRole('heading', { name: 'Create booking is done' })).toBeVisible();
  const canvas = page.getByLabel('Flow canvas');
  // The marks are the point of it, so all of them have to be on the screen.
  await expectAllInside(canvas, 5);

  await panel.getByRole('tab', { name: 'Stored in the context' }).click();
  await panel.getByLabel('Value 1').fill('450');
  await panel.getByRole('tab', { name: 'Run after it' }).click();
  await expect(panel.getByText('Client-side')).toBeVisible();
  await expect(panel.getByText('price: 450')).toBeVisible();

  await panel.getByRole('button', { name: /Initiate payment/ }).click();
  await panel.getByLabel('Body').fill('{"amount": 500}');
  await expect(
    panel.getByRole('heading', { name: 'Initiate payment is blocked with status 409' }),
  ).toBeVisible();
  await expect(panel.getByText('request.body.amount is 500')).toBeVisible();
  await expect(panel.getByText('context.price is 450')).toBeVisible();
  await expect(canvas.getByText('Blocked', { exact: true }).first()).toBeAttached();
  await panel.getByLabel('Body').fill('{"amount": 450');
  await expect(panel.getByText(/The body of the request is not valid JSON/)).toBeVisible();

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
  const version = await api.createFinalized(unique('Try'), checkedFlow(service.id));
  await page.goto(`/flows/${version.flowId}/versions/${version.id}`);

  await page.getByRole('button', { name: 'Try it out' }).click();
  const panel = panelOf(page);
  await panel.getByRole('button', { name: 'Paste curl' }).click();
  await page
    .getByLabel('Commands')
    .fill(
      "curl https://shop.test/bookings -H 'Cookie: a=secret' -d a=1\ncurl -X POST https://shop.test/booking",
    );
  const sent = page.waitForRequest('**/try');
  await page.getByRole('button', { name: 'Add requests' }).click();
  expect((await sent).postData()).not.toMatch(/secret|shop\.test/);
  await expect(panel.getByRole('heading', { name: 'Create booking is done' })).toBeVisible();
  await expect(panel.getByText(/The values of Cookie were taken out/)).toBeVisible();

  await panel.getByRole('button', { name: /No stage matches/ }).click();
  await expect(panel.getByText(/lets this request through unchecked/)).toBeVisible();
  await expect(panel.getByText('request.path is "/booking"').first()).toBeVisible();
  await panel.getByRole('button', { name: 'Go to its request, Create booking' }).click();
  await expect(
    page
      .getByRole('complementary', { name: 'Details' })
      .getByRole('heading', { name: 'Create booking' }),
  ).toBeVisible();
});

test('a narrow window shows the whole flow, too', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('try'));
  const version = await api.createFinalized(unique('Try'), checkedFlow(service.id));
  await page.goto(`/flows/${version.flowId}/versions/${version.id}`);
  const canvas = page.getByLabel('Stages of version 1');
  await expect(canvas.getByText('Create booking')).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: 'Try it out' }).click();
  await panelOf(page).getByRole('button', { name: 'Try the whole flow' }).click();
  await expectAllInside(canvas, 5);
});

test('has the full width of a small laptop, so that its tabs stay in one line', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const api = new TestApi(page);
  const service = await api.createService(unique('try'));
  const graph = checkedFlow(service.id);
  const { session } = await api.createDraft(unique('Try'), graph);
  const version = await api.createFinalized(unique('Try'), graph);
  for (const path of [`/editor/${session.id}`, `/flows/${version.flowId}/versions/${version.id}`]) {
    await page.goto(path);
    await page.getByRole('button', { name: 'Try it out' }).click();
    await panelOf(page).getByRole('button', { name: 'Try the whole flow' }).click();
    const tabs = panelOf(page).getByRole('tab');
    await expect(tabs).toHaveCount(4);
    const tops = await tabs.evaluateAll((all) => all.map((it) => it.getBoundingClientRect().top));
    expect(new Set(tops).size, path).toBe(1);
  }
});

test('a webhook finds its run by a value, and the panel says why when it does not', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('webhook'));
  const { session } = await api.createDraft(unique('Webhook'), flowFor(service.id));
  await page.goto(`/editor/${session.id}`);
  await page.getByRole('button', { name: 'Try it out' }).click();
  const panel = panelOf(page);
  await panel.getByRole('button', { name: 'Try the whole flow' }).click();
  const canvas = page.getByLabel('Flow canvas');
  // Nobody had to write a value or say that it comes from another system.
  await expect(canvas.getByText('Done', { exact: true })).toHaveCount(5);

  await panel.getByRole('button', { name: /Verify payment/ }).click();
  await expect(panel.getByText('A lookup found the run, and this stage counts.')).toBeVisible();
  await expect(panel.getByRole('checkbox', { name: /Sent by the browser/ })).not.toBeChecked();
  await panel.getByRole('button', { name: /Process payment/ }).click();
  await panel.getByRole('tab', { name: 'Stored in the context' }).click();
  await panel.getByLabel('Value 1').fill('5');
  await panel.getByRole('button', { name: /Verify payment/ }).click();
  await panel.getByLabel('Body').fill('{"paymentId": "5"}');
  await expect(panel.getByText('No run has the values of this request.')).toBeVisible();
  await expect(panel.getByText('payment: "5"')).toBeVisible();
  await expect(panel.getByText(/the text "5", and in the run the number 5/)).toBeVisible();
  await panel.getByLabel('Body').fill('{}');
  await expect(panel.getByText('request.body.paymentId is missing')).toBeVisible();
  await panel.getByLabel('Body').fill('{"paymentId": 5}');
  await expect(panel.getByText('A lookup found the run, and this stage counts.')).toBeVisible();
});
