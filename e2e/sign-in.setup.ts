import { expect, test } from '@playwright/test';
import { ADMIN_STATE } from '../playwright.config';
import type { User } from '../src/api/types';
import { adminAccount } from './support/admin';
import { TestApi } from './support/api';
import { hasProvider } from './support/provider';

// One sign-in for all tests, because the server limits how often an account can sign in.
test('signs in as an administrator', async ({ page }) => {
  const { email, password } = adminAccount();
  await page.goto('/flows');
  if (hasProvider) {
    await page.getByRole('button', { name: 'Sign in with a password instead' }).click();
  }
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Flows', exact: true })).toBeVisible();
  if (hasProvider) {
    // Otherwise the server lets no administrator change from a password to the provider.
    const api = new TestApi(page);
    const me = await api.send<User>('GET', '/auth/me');
    await api.send('PATCH', `/users/${me.id}`, { emergency: true });
  }
  await page.context().storageState({ path: ADMIN_STATE });
});
