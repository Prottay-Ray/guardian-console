import { expect, type Page } from '@playwright/test';

/** Waits for data and for parts of the page that arrive later, such as the canvas. */
export async function expectLoaded(page: Page): Promise<void> {
  const busy = page.locator('[aria-busy="true"]');
  await expect(busy.or(page.getByRole('status', { name: 'Loading' }))).toHaveCount(0);
}
