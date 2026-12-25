import { expect, test } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';

test.use({ viewport: { width: 375, height: 812 } });

/** What cannot wait until somebody is back at a desk. */
test('a flow can be stopped, changed and published on a phone', async ({ page }) => {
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
  await page.getByRole('tab', { name: 'Environments' }).click();
  const table = page.getByRole('table', { name: 'Settings in Production' });
  const dialog = page.getByRole('dialog');

  await table.getByRole('button', { name: 'Change for Whole environment' }).click();
  await dialog.getByRole('radio', { name: /Enforce/ }).check();
  await dialog.getByRole('button', { name: 'Review changes' }).click();
  await dialog.getByRole('button', { name: 'Publish to Production' }).click();
  await expect(table.getByText('Enforce')).toBeInViewport({ ratio: 1 });

  const toggle = table.getByRole('switch', { name: 'On for Whole environment' });
  await expect(toggle).toBeInViewport({ ratio: 1 });
  await toggle.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Switch off' }).click();
  await expect(toggle).not.toBeChecked();

  await page.getByRole('button', { name: 'Publish to Staging' }).click();
  await dialog.getByRole('button', { name: 'Publish to Staging' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('table', { name: 'Settings in Staging' })).toBeVisible();
});

test('no page is wider than a phone', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('phone'));
  const version = await api.createFinalized(unique('Phone'), flowFor(service.id));
  await api.publish(version, 'Staging', { audienceIds: ['team-a', 'team-b'] });
  const { id: environmentId } = await api.environment('Development');
  await api.send('POST', `/services/${service.id}/credentials`, { environmentId });
  const flow = `/flows/${version.flowId}`;
  const project = `/projects/${await api.mainProject()}`;
  const pages = [
    '/projects',
    ...['', '?tab=services', '?tab=people', '?tab=settings'].map((tab) => project + tab),
    '/flows',
    ...['', '?tab=history', '?tab=people', '?tab=environments', '?tab=settings'].map(
      (tab) => flow + tab,
    ),
    `${flow}/versions/${version.id}`,
    '/services',
    `/services/${service.id}`,
    '/environments',
    '/users',
    '/account',
  ];
  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    // Also what is cut off inside a table, where nothing shows that there is more.
    const cutOff = await page.evaluate(() =>
      [document.documentElement, ...Array.from(document.querySelectorAll('div:has(> table)'))].some(
        (element) => element.scrollWidth > element.clientWidth,
      ),
    );
    expect.soft(cutOff, path).toBe(false);
  }
});
