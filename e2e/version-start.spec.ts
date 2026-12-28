import { expect, test, type Page } from '@playwright/test';
import type { Flow, FlowRollout } from '../src/api/types';
import { expectAccessible } from './support/accessible';
import { flowFor, LONGEST_START_MS, TestApi, unique } from './support/api';
import { SdkInstance } from './support/sdk';
import { signInAs } from './support/sign-in';

/** The page asks every 5 seconds, and every 15 once a version is late. */
const shows = { timeout: 25_000 };

/** A flow whose first version runs in Production, in two instances, and a second one to publish. */
async function prepare(page: Page) {
  const api = new TestApi(page);
  await api.untilVersionsStart();
  const service = await api.createService(unique('start'));
  const graph = flowFor(service.id);
  const first = await api.createFinalized(unique('Start'), graph);
  await api.publish(first, 'Production');
  const connection = await api.connect(service, 'Production');
  const instances = [new SdkInstance(connection), new SdkInstance(connection)] as const;
  await Promise.all(instances.map((it) => it.update()));
  const second = await api.finalizeNext(first, graph);
  return { api, service, second, instances };
}

/** Publishes the second version in Enforce, the way people do it. */
async function publishSecond(page: Page, flowId: number) {
  await page.goto(`/flows/${flowId}?tab=environments`);
  await page.getByRole('button', { name: 'Publish to Production' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /^Enforce/ }).check();
  await dialog.getByRole('button', { name: 'Review changes' }).click();
  await dialog.getByRole('button', { name: 'Publish to Production' }).click();
  await expect(dialog).toContainText('Version 2 is published to Production');
  return dialog;
}

/** Five minutes are too long for a test, so only the page believes that they are over. */
async function makeLate(page: Page) {
  await page.route(/\/api\/v1\/flows\/\d+(\/environments\/\d+\/rollout)?$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as Flow | FlowRollout;
    for (const { start } of body.settings) {
      start.late = start.state === 'WAITING';
    }
    await route.fulfill({ response, json: body });
  });
}

test('a version waits for every instance, and then starts by itself', async ({ page }) => {
  test.setTimeout(60_000 + LONGEST_START_MS);
  const { second, instances } = await prepare(page);
  const [one, other] = instances;
  const dialog = await publishSecond(page, second.flowId);

  await expect(dialog).toContainText('Version 2 waits: 0 of 2 instances are ready');
  await expect(dialog).toContainText('Until then, new runs use version 1 in Monitor.');
  await expect(dialog.getByRole('button', { name: 'Start anyway' })).toBeHidden();
  await expectAccessible(page, 'a version that waits');
  await one.update();
  await expect(dialog).toContainText('Version 2 waits: 1 of 2 instances are ready', shows);

  await page.goto(`/flows/${second.flowId}`);
  const runs = page.getByRole('region', { name: 'Where it runs' });
  await expect(runs).toContainText('Version 2 waits: 1 of 2 instances are ready');
  await other.update();
  await expect(runs).toContainText('Version 2 has started: 0 of 2 instances use it so far', shows);
  await expect(runs).not.toContainText('New runs use it');
  await expectAccessible(page, 'a version that instances switch to');
  // The first request of an instance brings the start to it, and the one after that says so.
  await Promise.all(instances.map((it) => it.update()));
  await expect(runs).toContainText('Version 2 is in use by all 2 connected instances', shows);
  await expect(runs).toContainText('New runs use it in Enforce.');
  await expectAccessible(page, 'a version that is in use');
});

test('a version that is late can be started anyway or cancelled by those who may', async ({
  page,
  browser,
}) => {
  test.setTimeout(100_000 + LONGEST_START_MS);
  const { api, service, second, instances } = await prepare(page);
  const [one, other] = instances;
  await makeLate(page);
  const main = page.getByRole('main');

  await test.step('says why, and cancelling changes nothing for users', async () => {
    const dialog = await publishSecond(page, second.flowId);
    await dialog.getByRole('button', { name: 'Done' }).click();
    await one.update();
    await other.update({ unusable: { problem: 'RULE_UNKNOWN', usesOlderVersion: true } });
    await expect(main).toContainText('Version 2 still waits: 1 of 2 instances are ready', shows);
    await expect(main).toContainText(`Update the Guardian SDK in ${service.name}.`);
    await expectAccessible(page, 'a version that is late');

    const viewer = await api.createMember('Vera Viewer');
    await api.giveAccess(`/flows/${second.flowId}`, viewer.user, 'VIEWER');
    const guest = await signInAs(browser, viewer);
    await guest.goto(`/flows/${second.flowId}`);
    await expect(guest.getByRole('main')).toContainText(
      'Only managers of this flow can start it anyway or cancel it in Production.',
    );
    await guest.context().close();

    await main.getByRole('button', { name: 'Cancel version 2' }).click();
    const question = page.getByRole('alertdialog');
    await expect(question).toContainText('New runs go on with version 1 in Monitor');
    await expectAccessible(page, 'the question before cancelling');
    await question.getByRole('button', { name: 'Cancel version 2' }).click();
    await expect(page.getByText('Version 2 is cancelled in Production')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Settings in Production' })).not.toContainText(
      'Version 2',
    );
  });

  await test.step('starts without the instance that cannot use it', async () => {
    await publishSecond(page, second.flowId);
    await page.getByRole('dialog').getByRole('button', { name: 'Start anyway' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Start anyway' }).click();
    await expect(page.getByRole('dialog')).toContainText(
      'Version 2 has started, but not every instance can use it',
      shows,
    );
  });

  await test.step('the audit log knows who did it', async () => {
    await page.goto(`/audit?flow=${second.flowId}`);
    await expect(main).toContainText(/started version 2 of .* without waiting any longer/);
    await expect(main).toContainText(/cancelled version 2 of .* before it started/);
  });
});
