import { expect, test } from '@playwright/test';
import type { Environment } from '../src/api/types';
import { expectAccessible } from './support/accessible';
import { flowFor, LONGEST_START_MS, TestApi, unique } from './support/api';
import { SdkInstance } from './support/sdk';

/** The page asks every 5 seconds. */
const shows = { timeout: 25_000 };
/** With this, the console offers to cancel at once instead of after 5 minutes. */
const cannotUseIt = { unusable: { problem: 'RULE_UNKNOWN', usesOlderVersion: true } };

test('a setting for audiences that is extended goes on for them, and can go back', async ({
  page,
}) => {
  test.setTimeout(60_000 + LONGEST_START_MS);
  const api = new TestApi(page);
  await api.untilVersionsStart();
  const service = await api.createService(unique('extended'));
  // Of its own, because this test tries to protect it.
  const environment = await api.send<Environment>('POST', '/environments', {
    name: unique('Rehearsal'),
  });
  const { name } = environment;
  const graph = flowFor(service.id);
  const first = await api.createFinalized(unique('Extended'), graph);

  try {
    await api.publish(first, name, { audienceIds: ['team-a'] });
    const instance = new SdkInstance(await api.connect(service, name));
    await instance.update();
    const second = await api.finalizeNext(first, graph);

    await page.goto(`/flows/${first.flowId}?tab=environments`);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: 'Change for team-a' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: /^Whole environment/ }).check();
    await dialog.getByRole('combobox', { name: 'Version' }).click();
    await page.getByRole('option', { name: /^Version 2/ }).click();
    await dialog.getByRole('button', { name: `Publish to ${name}` }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(main).toContainText(
      'Until then, new runs use version 1 in Monitor (team-a) and no version (everybody else).',
    );
    await expect(main).toContainText('for team-a');
    await expectAccessible(page, 'a setting that is being extended');

    await page.goto('/environments');
    await page.getByRole('button', { name }).click();
    await page.getByRole('switch', { name: 'Protect it like Production' }).click();
    await expect(page.getByRole('dialog')).toContainText('wait until its version has started');

    await instance.update(cannotUseIt);
    await page.goto(`/flows/${second.flowId}?tab=environments`);
    await main.getByRole('button', { name: 'Cancel version 2' }).click(shows);
    const question = page.getByRole('alertdialog');
    await expect(question).toContainText('New runs for team-a go on with version 1 in Monitor');
    await question.getByRole('button', { name: 'Cancel version 2' }).click();
    await expect(
      page.getByText(`Version 2 is cancelled in ${name}`, { exact: true }),
    ).toBeVisible();
    const settings = page.getByRole('table', { name: `Settings in ${name}` });
    await expect(settings.getByRole('row', { name: /team-a.*Version 1/ })).toBeVisible();
    await expect(settings).not.toContainText('Version 2');
  } finally {
    // The other tests must not meet it. It was used, so it can only be switched off.
    await api.changeSetting(first, { enabled: false });
    await api.send('PATCH', `/environments/${environment.id}`, { status: 'INACTIVE' });
  }
});

test('cancelling says what to do when the version from before cannot run', async ({ page }) => {
  test.setTimeout(60_000 + LONGEST_START_MS);
  const api = new TestApi(page);
  await api.untilVersionsStart();
  const [service, payment] = [
    await api.createService(unique('booking')),
    await api.createService(unique('payment')),
  ];
  const graph = flowFor(service.id);
  const [, ...others] = graph.stages;
  const withPayment = {
    ...graph,
    stages: graph.stages.map((it) =>
      it === others.at(-1) ? { ...it, serviceId: payment.id } : it,
    ),
  };
  const first = await api.createFinalized(unique('Return'), withPayment);
  await api.publish(first, 'Development');
  const instance = new SdkInstance(await api.connect(service, 'Development'));
  await instance.update();
  const second = await api.finalizeNext(first, graph);
  const third = await api.finalizeNext(first, graph);
  // Version 2 waits, is switched off and replaced. So version 1 neither runs nor waits.
  await api.changeSetting(first, { versionId: second.id });
  await api.changeSetting(first, { enabled: false });
  await api.changeSetting(first, { versionId: third.id, enabled: true });
  await api.send('PATCH', `/services/${payment.id}`, { status: 'INACTIVE', evenIfDelivered: true });
  await instance.update(cannotUseIt);

  await page.goto(`/flows/${first.flowId}?tab=environments`);
  await page.getByRole('main').getByRole('button', { name: 'Cancel version 3' }).click(shows);
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('If instances no longer have version 1, it waits for them');
  const cancel = question.getByRole('button', { name: 'Cancel version 3' });
  await cancel.click();
  await expect(question.getByRole('alert')).toContainText('version 3 still waits');
  await expect(question).toContainText('The service is switched off. Activate it, or publish');
  await expectAccessible(page, 'a version that cannot be cancelled');

  // Doing what it says is enough.
  await api.send('PATCH', `/services/${payment.id}`, { status: 'ACTIVE' });
  await cancel.click();
  await expect(page.getByText('Version 3 is cancelled in Development')).toBeVisible();
});
