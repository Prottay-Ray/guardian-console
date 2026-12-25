import { expect, type Browser, type Page } from '@playwright/test';
import type { TestApi } from './api';

type Account = Awaited<ReturnType<TestApi['createMember']>>;

/** Opens the console for somebody else, next to the page of the administrator. */
export async function signInAs(browser: Browser, { email, password }: Account): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'Flows' }).click();
  await expect(page.getByRole('heading', { name: 'Flows', exact: true })).toBeVisible();
  return page;
}
