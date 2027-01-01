import { expect, test } from '@playwright/test';
import { KEYS } from '../src/test/booking-flow';
import { flowFor, LONGEST_START_MS, TestApi, unique } from './support/api';
import { SdkInstance } from './support/sdk';

test('a flow never looks healthy while it protects nothing', async ({ page }) => {
  // The page is never loaded again on the way, because it asks the server by itself.
  test.setTimeout(90_000 + LONGEST_START_MS);
  const shows = { timeout: 15_000 };
  const api = new TestApi(page);
  await api.untilVersionsStart();
  const service = await api.createService(unique('health'));
  const name = unique('Health');
  const version = await api.createFinalized(name, flowFor(service.id));
  await api.publish(version, 'Development');
  const flowPage = `/flows/${version.flowId}`;
  const servicePage = `/services/${service.id}`;
  const runs = page.getByRole('region', { name: 'Where it runs' });
  const promise = runs.getByText(/^Guardian lets every request through/);

  await test.step('no instance is connected', async () => {
    await page.goto(flowPage);
    await expect(runs).toContainText(`No instance of ${service.name} is connected`);
    await expect(promise).toBeHidden();
  });

  const instance = new SdkInstance(await api.connect(service, 'Development'));

  await test.step('an instance has the version, but does not say whether it works', async () => {
    await instance.pull();
    await instance.pull();
    // Nobody was connected, so the version had nobody to wait for.
    await expect(runs).toContainText(/Nothing is known about the connected instance/, shows);
    await expect(promise).toBeHidden();
  });

  await test.step('it reports, and no request came yet', async () => {
    await instance.report();
    await expect(runs).toContainText('No request yet at any stage', shows);
    await expect(runs).not.toContainText('Nothing is known', shows);
  });

  await test.step('a stage fits nothing, and storage is missing: every page says so', async () => {
    await instance.report({ serverSideStorage: null, unhandled: [KEYS.verify] });
    const problems = runs.getByText('Version 1 does not work completely');
    await expect(problems).toBeVisible(shows);
    await expect(promise).toBeHidden();
    await expect(runs).toContainText(/Verify payment.*fit nothing that/);
    await expect(runs).toContainText(
      `Set guardian.redis.url in the configuration of ${service.name}`,
    );

    await page.goto(servicePage);
    const usage = page.getByRole('main');
    await page.getByRole('tab', { name: 'Flows 1 problem' }).click();
    await expect(usage).toContainText('Version 1 does not work completely in Development');
    await page.goto(`/flows?q=${name}`);
    await expect(page.getByRole('row', { name: name })).toContainText('4 stages do not work');

    await page.goto(`${flowPage}?tab=environments`);
    await page.getByRole('button', { name: 'Publish to Production' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: /^Enforce/ }).check();
    await dialog.getByRole('button', { name: 'Review changes' }).click();
    await expect(dialog).toContainText('Version 1 does not work completely in Development');
    await dialog.getByRole('button', { name: 'Back' }).click();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
  });

  await test.step('the editor says it at the stage, without calling the draft wrong', async () => {
    await page.goto(flowPage);
    await page.getByRole('button', { name: 'New version' }).click();
    const canvas = page.getByRole('main');
    await expect(canvas.getByText('Does not work', { exact: true })).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'No problems' })).toBeVisible();
    await canvas.getByText('Verify payment', { exact: true }).click();
    const settings = page.getByRole('complementary', { name: 'Settings' });
    await expect(settings).toContainText(
      'This stage does not work in Development, where version 1 runs',
    );
  });

  await test.step('everything works, and has had requests', async () => {
    await instance.report({ matched: Object.values(KEYS) });
    await page.goto(flowPage);
    await expect(runs).toContainText('Every stage has had requests');
    await expect(promise).toBeVisible(shows);
    await expect(runs).not.toContainText('does not work');
  });
});
