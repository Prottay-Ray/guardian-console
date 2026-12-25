import { expect, test, type Page } from '@playwright/test';
import { TestApi, unique } from './support/api';

/** Moves through the page with Tab until the wanted control has the focus. */
async function tabTo(page: Page, name: string | RegExp, key = 'Tab'): Promise<void> {
  for (let step = 0; step < 60; step += 1) {
    await page.keyboard.press(key);
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLInputElement | null;
      const labels = Array.from(element?.labels ?? []).map((label) => label.textContent);
      const names = [element?.getAttribute('aria-label'), labels.join(' '), element?.textContent];
      return names.find(Boolean) ?? '';
    });
    const matches = typeof name === 'string' ? focused.trim() === name : name.test(focused.trim());
    if (matches) {
      return;
    }
  }
  throw new Error(`Could not reach ${String(name)} with the keyboard`);
}

test('builds and finalizes a flow without a mouse', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('orders'));
  // The filter only appears when there are more services than fit at a glance.
  await Promise.all(Array.from({ length: 8 }, () => api.createService(unique('service'))));
  // The filter also chooses the project of the new flow.
  await page.goto(`/flows?project=${await api.mainProject()}`);
  await expect(page.getByRole('heading', { name: 'Flows', exact: true })).toBeVisible();

  await tabTo(page, 'New flow');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByLabel('Name')).toBeFocused();
  await page.keyboard.type(unique('Order'));
  await page.keyboard.press('Enter');

  const name = page
    .getByRole('complementary', { name: 'Settings' })
    .getByLabel('Name', { exact: true });
  await expect(page.getByRole('heading', { name: 'Flow settings' })).toBeVisible();
  await tabTo(page, 'Filter services');
  await page.keyboard.type(service.name);
  await tabTo(page, service.name);
  await page.keyboard.press('Enter');
  await expect(name).toBeFocused();
  await page.keyboard.type('Create order');
  await tabTo(page, 'Path');
  await page.keyboard.type('/orders');
  await tabTo(page, /^Browser cookie/);
  await page.keyboard.press('Space');
  await tabTo(page, 'Keep it for');
  await page.keyboard.type('10');

  // The command menu adds the next stage after the selected one.
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type(service.name);
  await page.keyboard.press('Enter');
  await expect(name).toBeFocused();
  await page.keyboard.type('Confirm order');
  await tabTo(page, 'Path');
  await page.keyboard.type('/orders/confirm');

  await expect(page.getByRole('button', { name: 'No problems' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('finalize');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await tabTo(page, 'Finalize');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /Version 1/ })).toBeVisible();
});
