import { expect, test } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';
import { expectLoaded } from './support/loaded';

test.use({ viewport: { width: 375, height: 812 } });

/** What cannot wait until somebody is back at a desk. */
test(
  'a flow can be stopped, changed and published on a phone',
  { tag: '@every-browser' },
  async ({ page }) => {
    const api = new TestApi(page);
    const service = await api.createService(unique('phone'));
    const name = unique('Phone');
    const version = await api.createFinalized(name, flowFor(service.id));
    await api.publish(version, 'Production');

    await page.goto('/services');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('menuitem', { name: 'Flows' }).click();
    await page.getByRole('searchbox', { name: 'Filter by name' }).fill(name);
    await page.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { name: 'Production' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('tab', { name: 'Environments' }).click();
    const table = page.getByRole('table', { name: 'Settings in Production' });
    const dialog = page.getByRole('dialog');

    await table.getByRole('button', { name: 'Change for Whole environment' }).click();
    await dialog.getByRole('radio', { name: /Enforce/ }).check();
    await dialog.getByRole('button', { name: 'Review changes' }).click();
    await dialog.getByRole('button', { name: 'Apply to Production' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(table.getByText('Enforce')).toBeVisible();

    const toggle = table.getByRole('switch', { name: 'On for Whole environment' });
    // When the version had to wait, a message above the table says that it has started, and takes room.
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toBeInViewport({ ratio: 1 });
    await toggle.click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Switch off' }).click();
    await expect(toggle).not.toBeChecked();

    await page.getByRole('button', { name: 'Publish to Staging' }).click();
    await dialog.getByRole('button', { name: 'Publish to Staging' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('table', { name: 'Settings in Staging' })).toBeVisible();
  },
);

// 320 pixels is also what is left of a window of 1280 pixels when someone zooms to 400 %.
test('no page is wider than the smallest phone', async ({ page }) => {
  // Opens more than twenty pages.
  test.slow();
  await page.setViewportSize({ width: 320, height: 568 });
  const api = new TestApi(page);
  const service = await api.createService(unique('phone'));
  const version = await api.createFinalized(unique('Phone'), flowFor(service.id));
  await api.publish(version, 'Staging', { audienceIds: ['team-a', 'team-b'] });
  const { id: environmentId } = await api.environment('Development');
  await api.send('POST', `/services/${service.id}/credentials`, { environmentId });
  const { session } = await api.createDraft(unique('Phone'), flowFor(service.id));
  const flow = `/flows/${version.flowId}`;
  const project = `/projects/${await api.mainProject()}`;
  const pages = [
    '/projects',
    ...['', '?tab=services', '?tab=people', '?tab=settings'].map((tab) => project + tab),
    '/flows',
    ...[
      '',
      '?tab=versions',
      '?tab=history',
      '?tab=people',
      '?tab=environments',
      '?tab=settings',
    ].map((tab) => flow + tab),
    `${flow}/versions/${version.id}`,
    '/services',
    ...['', '?tab=flows', '?tab=settings'].map((tab) => `/services/${service.id}${tab}`),
    '/environments',
    '/users',
    '/audit',
    '/account',
    '/agent-tokens?view=all',
    `/editor/${session.id}`,
  ];
  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectLoaded(page);
    // Also what is cut off inside a table, where nothing shows that there is more.
    const cutOff = await page.evaluate(() =>
      [document.documentElement, ...Array.from(document.querySelectorAll('div:has(> table)'))].some(
        (element) => element.scrollWidth > element.clientWidth,
      ),
    );
    expect.soft(cutOff, path).toBe(false);
  }
});

test('an agent can be connected and stopped on the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/agent-tokens');
  await page.getByRole('button', { name: 'Create token' }).click();
  const dialog = page.getByRole('dialog');
  const name = unique('Phone');
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByRole('radio', { name: /^All my flows/ }).check();
  await dialog.getByRole('button', { name: 'Create token' }).click();
  for (const agent of ['Claude Code', 'Codex', 'Cursor', 'Another agent']) {
    await dialog.getByRole('tab', { name: agent }).click();
    const cutOff = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[role=dialog], [role=dialog] :is(div, pre)'))
        .filter((element) => element.scrollWidth > element.clientWidth + 1)
        .map((element) => element.textContent),
    );
    expect.soft(cutOff, agent).toEqual([]);
  }
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: `Revoke ${name}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByRole('button', { name: `Revoke ${name}` })).toHaveCount(0);
});

test('a flow can be built in the outline of a narrow window', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('phone'));
  const { session } = await api.createDraft(unique('Narrow'), flowFor(service.id));
  const builder = new Builder(page);
  const outline = page.getByRole('list', { name: 'Stages' });
  await page.goto(`/editor/${session.id}`);
  const last = outline.getByRole('listitem').filter({ hasText: 'End' }).first();
  await last.getByRole('button', { name: /^Add a stage after/ }).click();
  await builder.describeStage('Added on a phone', '/orders/phone');
  await expect(builder.field('Name')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(
    outline.getByRole('button', { name: 'Added on a phone', exact: true }),
  ).toBeFocused();
  await builder.expectNoProblems();
  // It opens below all stages, where nobody would look for it.
  await page.getByRole('button', { name: 'No problems' }).click();
  await expect(page.getByRole('region', { name: 'Problems' })).toBeInViewport({ ratio: 0.9 });
});

test('the bar of the editor leaves the phone to the flow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = new TestApi(page);
  const service = await api.createService(unique('bar'));
  const { session } = await api.createDraft(unique('Bar'), flowFor(service.id));
  await page.goto(`/editor/${session.id}`);
  await expect(page.getByRole('button', { name: 'No problems' })).toBeVisible();
  const bar = await page.getByRole('banner').boundingBox();
  // Three rows.
  expect(bar?.height).toBeLessThan(140);
});
