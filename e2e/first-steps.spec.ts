import { expect, test } from '@playwright/test';
import { TestApi, unique } from './support/api';
import { Builder } from './support/builder';

/** Everything that was red for a moment, also between two checks of the server. */
declare global {
  interface Window {
    seenRed: string[];
  }
}

test('builds the flow of the first guide without seeing anything red', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('shop'));
  // With several services, the first stage always asks for one, whatever other tests have left.
  await api.createService(unique('other'));
  const builder = new Builder(page);
  await page.goto(`/flows?project=${await api.mainProject()}`);
  await page.getByRole('button', { name: 'New flow' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill(unique('Order'));
  await page.getByRole('button', { name: 'Start building' }).click();
  const start = page.getByRole('button', { name: 'Add the first stage' });
  await expect(start).toBeVisible();
  await page.evaluate(() => {
    window.seenRed = [];
    const look = () => {
      document.querySelectorAll('.text-danger, [aria-invalid="true"]').forEach((it) => {
        // A line for a message that is not there has no size.
        if (it.getClientRects().length > 0) {
          window.seenRed.push(it.closest('button, [data-issue], div')?.textContent ?? '');
        }
      });
    };
    new MutationObserver(look).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  });
  const checked = () =>
    page.waitForResponse((it) => it.url().endsWith('/validate') && it.status() === 200);
  const steps = async (name: string, path: string) => {
    await expect(builder.field('Name')).toBeFocused();
    for (const [label, text] of [
      ['Name', name],
      ['Path', path],
    ] as const) {
      const answer = checked();
      await builder.field(label).fill('');
      await builder.field(label).pressSequentially(text, { delay: 30 });
      await answer;
    }
  };

  await start.click();
  await page.getByRole('menuitem', { name: service.name }).click();
  await steps('Order', '/orders');
  const missing = page.getByRole('button', { name: '1 still missing', exact: true });
  await expect(missing).toBeVisible();
  await missing.click();
  await expect(page.getByRole('region', { name: 'Problems' })).toContainText('Add the next stage');
  await missing.click();

  await builder.canvas.getByRole('button', { name: 'Add a stage after Order' }).click();
  await steps('Check out', '/checkout');
  await builder.expectNoProblems();
  await page.getByRole('button', { name: 'Finalize' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click();
  await expect(page.getByRole('button', { name: 'Publish version 1' })).toBeVisible();
  expect(await page.evaluate(() => window.seenRed)).toEqual([]);
});
