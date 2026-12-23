import { expect, test } from '@playwright/test';
import { ADMIN_STATE } from '../playwright.config';
import { adminAccount } from './support/admin';

// One sign-in for all tests, because the server limits how often an account can sign in.
test('signs in as an administrator', async ({ page }) => {
  const { email, password } = adminAccount();
  await page.goto('/flows');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Flows', exact: true })).toBeVisible();
  await page.context().storageState({ path: ADMIN_STATE });
});
