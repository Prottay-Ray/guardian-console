import { expect, test } from '@playwright/test';
import type { Project } from '../src/api/types';
import { expectAccessible } from './support/accessible';
import { flowFor, TestApi, unique } from './support/api';

test('creates, rotates and revokes a credential', async ({ page }) => {
  const service = await new TestApi(page).createService(unique('sdk'));
  await page.goto(`/services/${service.id}`);
  await page.getByRole('button', { name: 'Create credential for Staging' }).click();

  const secrets = [await storeSecret()];
  await page.getByRole('button', { name: 'Rotate credential for Staging' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Rotate' }).click();
  secrets.push(await storeSecret());
  expect(new Set(secrets).size).toBe(2);

  // Everything but the secret can be seen again.
  await page.getByRole('button', { name: 'Set up the SDK for Staging' }).click();
  const configuration = page.getByRole('dialog', { name: /^Connect / });
  await expect(configuration.getByRole('group', { name: 'Settings' })).toContainText(
    `guardian.service-name=${service.name}`,
  );
  await configuration.getByRole('button', { name: 'Done' }).click();

  const working = page.getByRole('list', { name: 'Credentials for Staging', exact: true });
  const retiring = working.getByRole('listitem').filter({ hasText: 'Retiring' });
  await retiring.getByRole('button', { name: /^More for credential/ }).click();
  await page.getByRole('menuitem', { name: 'Revoke' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
  await page.getByRole('button', { name: 'Show ended credentials for Staging' }).click();
  const ended = page.getByRole('list', { name: 'Ended credentials for Staging' });
  await expect(ended.getByText('Revoked', { exact: true })).toBeVisible();
  await expect(working.getByText('Active')).toBeVisible();

  // The secret must be gone for good once its dialog is closed.
  const traces = await page.evaluate(() =>
    [document.body.innerHTML, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].join(),
  );
  secrets.forEach((secret) => expect(traces).not.toContain(secret));

  async function storeSecret(): Promise<string> {
    const dialog = page.getByRole('dialog', { name: /^Connect / });
    const secret = await dialog.getByLabel('Secret', { exact: true }).inputValue();
    await expect(dialog.getByRole('button', { name: 'Done' })).toBeDisabled();
    await dialog.getByLabel('I have stored the secret').check();
    await dialog.getByRole('button', { name: 'Done' }).click();
    return secret;
  }
});

test('limits from which networks a service connects', async ({ page }) => {
  const service = await new TestApi(page).createService(unique('sdk'));
  await page.goto(`/services/${service.id}`);
  const staging = page.getByRole('region', { name: 'Staging' });
  await staging.getByRole('button', { name: /^Limit networks/ }).click();
  const network = page.getByLabel('Network 1', { exact: true });
  await network.fill('10.1.2.3/8');
  await save();
  await expect(network).toHaveAccessibleDescription(/10\.0\.0\.0\/8/);

  await network.fill('10.0.0.0/8');
  await save();
  await expect(staging.getByText('10.0.0.0/8')).toBeVisible();

  async function save() {
    await page.getByRole('button', { name: 'Review change' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
  }
});

test('a failed refresh does not take the new secret away', async ({ page }) => {
  const service = await new TestApi(page).createService(unique('sdk'));
  await page.clock.install();
  await page.goto(`/services/${service.id}`);
  await page.getByRole('button', { name: 'Create credential for Staging' }).click();
  const dialog = page.getByRole('dialog', { name: /^Connect / });
  await expect(dialog).toBeVisible();

  let refused = 0;
  await page.route(`**/api/v1/services/${service.id}`, (route) => {
    refused += 1;
    return route.fulfill({ status: 500, body: '' });
  });
  await page.clock.runFor(60_000);
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true })),
  );
  await expect(async () => {
    await page.clock.runFor(5000);
    expect(refused).toBeGreaterThan(2);
  }).toPass();
  await page.clock.runFor(5000);
  await expect(dialog.getByLabel('Secret', { exact: true })).not.toHaveValue('');
});

test('clearing the grace period of a service is an error, not a crash', async ({ page }) => {
  const service = await new TestApi(page).createService(unique('service'));
  await page.goto(`/services/${service.id}?tab=settings`);
  const period = page.getByLabel('Rotation grace period', { exact: true });
  await period.fill('');
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect(period).toHaveAttribute('aria-invalid', 'true');
});

test('an invited member sets a password, signs in and sees nothing yet', async ({
  page,
  browser,
}) => {
  const id = unique('member');
  const password = `${unique('password')}-${unique('more')}`;
  await page.goto('/users');
  await page.getByRole('button', { name: 'Add user' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(id);
  await dialog.getByLabel('Email').fill(`${id}@example.test`);
  await dialog.getByRole('button', { name: 'Add user' }).click();
  await expect(dialog.getByText(/sees nothing until someone adds them/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Create setup link' }).click();
  const pass = page.getByRole('dialog', { name: 'Pass on the setup link' });
  const link = new URL(await pass.getByLabel('Setup link', { exact: true }).inputValue());
  await page.keyboard.press('Escape');
  await pass.getByLabel('I have copied the link').check();
  await pass.getByRole('button', { name: 'Done' }).click();

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const guest = await context.newPage();
  // A broken link first, then the right one in the same tab, which does not reload the page.
  await guest.goto(`${link.pathname}#user=0&token=none`);
  await expect(guest.getByText(/invalid, has expired/)).toBeVisible();
  await guest.evaluate((hash) => (window.location.hash = hash), link.hash);
  await expect(guest.getByLabel('New password')).toBeVisible();
  expect(guest.url()).not.toContain('token');
  await guest.getByLabel('New password').fill(password);
  await guest.getByLabel('Repeat password').fill(password);
  await guest.getByRole('button', { name: 'Set password' }).click();

  await guest.getByLabel('Email').fill(`${id}@example.test`);
  await guest.getByLabel('Password').fill(password);
  await guest.getByRole('button', { name: 'Sign in' }).click();
  await expect(guest.getByText('You have no access to a flow yet')).toBeVisible();
  await expect(guest.getByRole('button', { name: 'New flow' })).toHaveCount(0);
  await expect(guest.getByRole('link', { name: 'Users' })).toHaveCount(0);
  await guest.goto('/users');
  await expect(guest.getByText(/administrator/i).first()).toBeVisible();

  await guest.goto(link.pathname + link.hash);
  await expect(guest.getByText(/invalid, has expired or was already used/)).toBeVisible();
  await context.close();
});

test('a new address of someone invited needs a new link, and the old one ends', async ({
  page,
}) => {
  const id = unique('mistyped');
  await page.goto('/users');
  await page.getByRole('button', { name: 'Add user' }).click();
  const adding = page.getByRole('dialog');
  await adding.getByLabel('Name').fill(id);
  await adding.getByLabel('Email').fill(`${id}@exmaple.test`);
  await adding.getByRole('button', { name: 'Add user' }).click();
  const old = await createLink();
  await adding.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: id }).click();
  const drawer = page.getByRole('dialog', { name: id });
  await drawer.getByLabel('Email').fill(`${id}@example.test`);
  await expect(drawer.getByText(/stops working/)).toBeVisible();
  await expectAccessible(page, 'A new address');
  await drawer.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('dialog', { name: `${id} needs a new link` })).toContainText(
    `The address is now ${id}@example.test`,
  );
  await expectAccessible(page, 'A new link');
  const fresh = await createLink();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('row').filter({ hasText: id })).toContainText(`${id}@example.test`);

  await page.goto(old.pathname + old.hash);
  await expect(page.getByText(/invalid, has expired/)).toBeVisible();
  await page.evaluate((hash) => (window.location.hash = hash), fresh.hash);
  await expect(page.getByLabel('New password')).toBeVisible();

  async function createLink(): Promise<URL> {
    await page.getByRole('button', { name: 'Create setup link' }).click();
    const pass = page.getByRole('dialog', { name: 'Pass on the setup link' });
    const link = new URL(await pass.getByLabel('Setup link', { exact: true }).inputValue());
    await pass.getByLabel('I have copied the link').check();
    await pass.getByRole('button', { name: 'Done' }).click();
    return link;
  }
});

test('a service that is in use names the flows to change first', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('in-use'));
  const name = unique('Uses the service');
  await api.publish(await api.createFinalized(name, flowFor(service.id)), 'Staging');

  await page.goto(`/services/${service.id}?tab=settings`);
  await page.getByRole('button', { name: 'Deactivate' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Deactivate' }).click();
  await dialog.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Settings in Staging' })).toBeVisible();
});

test('the arrow before a link to the page above follows that link', async ({ page }) => {
  const service = await new TestApi(page).createService(unique('service'));
  await page.goto(`/services/${service.id}`);
  const link = page.getByRole('main').getByRole('link', { name: 'Services', exact: true });
  const arrow = await link.locator('..').locator('svg').boundingBox();
  if (!arrow) {
    throw new Error('The arrow is not visible');
  }
  await page.mouse.click(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2);
  await expect(page).toHaveURL(/\/services$/);
});

test('an administrator assigns several services to a project at once', async ({ page }) => {
  const api = new TestApi(page);
  const names = ['first', 'second', 'third'].map(unique);
  for (const name of names) {
    await api.createService(name);
  }
  const project = await api.send<Project>('POST', '/projects', { name: unique('Several') });
  await page.goto(`/projects/${project.id}?tab=services`);
  await page.getByRole('button', { name: 'Assign services' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Assign services' });
  for (const name of names) {
    await dialog.getByRole('searchbox', { name: 'Search services' }).fill(name);
    await dialog.getByRole('checkbox', { name }).check();
  }
  await expectAccessible(page, 'several services');
  await dialog.getByRole('button', { name: 'Assign 3 services' }).click();
  await expect(dialog).toBeHidden();
  for (const name of names) {
    await expect(page.getByRole('link', { name })).toBeVisible();
  }
});
