import { expect, test, type Browser, type Page } from '@playwright/test';
import type { UserRole } from '../src/api/types';
import { expectAccessible } from './support/accessible';
import { adminAccount } from './support/admin';
import { TestApi } from './support/api';
import { createPerson, hasProvider, signInAtProvider, type Person } from './support/provider';

test.skip(!hasProvider, 'Needs a server with single sign-on');

/** Someone who can use both the provider and Guardian. */
async function addPerson(admin: Page, name: string, role: UserRole = 'MEMBER'): Promise<Person> {
  const person = await createPerson(name);
  await new TestApi(admin).send('POST', '/users', {
    displayName: name,
    email: person.email,
    role,
  });
  return person;
}

/** A browser of its own, in which nobody is signed in. */
async function openAs(browser: Browser, path: string): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

async function signIn(browser: Browser, person: Person, path = '/'): Promise<Page> {
  const page = await openAs(browser, path);
  await page.getByRole('link', { name: 'Sign in with Keycloak' }).click();
  await signInAtProvider(page, person);
  return page;
}

/** On the server only, as a long break would. */
async function endSession(page: Page): Promise<void> {
  // A request that is still on its way would open the dialog at once, over the link that is clicked next.
  await page.waitForLoadState('networkidle');
  await new TestApi(page).send('POST', '/auth/logout');
}

test('somebody new signs in with the provider and lands where they wanted to go', async ({
  page,
  browser,
}) => {
  const person = await createPerson('Nia New');
  await page.goto('/users');
  await page.getByRole('button', { name: 'Add user' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Name')).toBeFocused();
  await dialog.getByLabel('Name').fill(person.name);
  await dialog.getByLabel('Email').fill(person.email);
  await dialog.getByRole('button', { name: 'Add user' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Address to pass on' })).toHaveValue(
    new URL(page.url()).origin,
  );

  const theirs = await signIn(browser, person, '/account?from=email');
  await expect(theirs).toHaveURL('/account?from=email');
  await expect(theirs.getByText('You sign in with Keycloak.')).toBeVisible();
  await expect(theirs.getByRole('button', { name: 'Change password' })).toBeHidden();

  // The provider now decides about the address, so an administrator cannot change it here.
  await page.goto('/users');
  await page.getByRole('row').filter({ hasText: person.email }).getByRole('button').click();
  const drawer = page.getByRole('dialog', { name: person.name });
  await expect(drawer.getByText(/linked to Keycloak, so change the address there/)).toBeVisible();
  await expect(drawer.getByLabel('Email')).toHaveCount(0);
});

test('somebody without an account learns what to do', async ({ browser }) => {
  const page = await signIn(browser, await createPerson('Uma Unknown'), '/services');
  await expect(page.getByRole('alert')).toContainText('Ask a Guardian administrator to add you');
  await expect(page.getByRole('link', { name: 'Sign in with Keycloak' })).toBeVisible();
});

test(
  'confirming in a second tab keeps what was entered, and changes nothing by itself',
  { tag: '@every-browser' },
  async ({ page: admin, browser }) => {
    const person = await addPerson(admin, 'Ada Admin', 'ADMIN');
    const other = await createPerson('Otto Other');
    const page = await signIn(browser, person, '/users');
    // Right after signing in, the server would not ask. The rest is real.
    let mustConfirm = true;
    await page.route('**/api/v1/users', (route) =>
      mustConfirm && route.request().method() === 'POST'
        ? route.fulfill({
            status: 403,
            contentType: 'application/problem+json',
            body: JSON.stringify({ status: 403, code: 'REAUTHENTICATION_REQUIRED' }),
          })
        : route.continue(),
    );
    await page.getByRole('button', { name: 'Add user' }).click();
    await page.getByLabel('Name').fill(other.name);
    await page.getByLabel('Email').fill(other.email);
    await page.getByRole('radio', { name: /Administrator/ }).check();
    await page.getByRole('dialog').getByRole('button', { name: 'Add user' }).click();

    const confirm = page.getByRole('dialog', { name: 'Confirm that it is you' });
    const [tab] = await Promise.all([
      page.waitForEvent('popup'),
      confirm.getByRole('button', { name: 'Confirm with Keycloak' }).click(),
    ]);
    await expect(confirm).toContainText('Sign in to Keycloak in the new tab');
    await expectAccessible(page, 'Confirming');
    const closed = tab.waitForEvent('close');
    await signInAtProvider(tab, person);
    await closed;

    const done = page.getByRole('dialog', { name: 'Confirmed' });
    await expect(done.getByRole('button', { name: 'Continue' })).toBeFocused();
    await expect(done).toContainText('Nothing has changed yet');
    mustConfirm = false;
    await done.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('dialog', { name: `${other.name} was added` })).toBeVisible();
  },
);

test('a session that ends while someone works goes on after a second tab', async ({
  page: admin,
  browser,
}) => {
  const person = await addPerson(admin, 'Eda Editor');
  const page = await signIn(browser, person, '/account');
  await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
  await endSession(page);
  await page.getByRole('link', { name: 'Services' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sign in again' });
  const [tab] = await Promise.all([
    page.waitForEvent('popup'),
    dialog.getByRole('button', { name: 'Sign in with Keycloak' }).click(),
  ]);
  // The provider still knows the person, so it may send them back without a question.
  await Promise.race([tab.waitForEvent('close'), signInAtProvider(tab, person)]).catch(() => null);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Services', exact: true })).toBeVisible();
});

test(
  'the work goes on when the browser keeps the second tab open',
  { tag: '@every-browser' },
  async ({ page: admin, browser }) => {
    const person = await addPerson(admin, 'Kim Keeper');
    const page = await signIn(browser, person, '/account');
    await expect(page.getByRole('heading', { name: 'Your account' })).toBeVisible();
    await page.context().addInitScript(() => {
      window.close = () => undefined;
    });
    await endSession(page);
    await page.getByRole('link', { name: 'Services' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sign in again' });
    const [tab] = await Promise.all([
      page.waitForEvent('popup'),
      dialog.getByRole('button', { name: 'Sign in with Keycloak' }).click(),
    ]);
    const done = tab.getByText('Close this tab, and go on in the one that you came from.');
    await expect(done.or(tab.getByRole('button', { name: 'Sign In' }))).toBeVisible();
    if (!(await done.isVisible())) {
      await signInAtProvider(tab, person);
    }
    await expect(done).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Services', exact: true })).toBeVisible();
  },
);

test('the emergency account signs in with its password', async ({ browser }) => {
  const { email, password } = adminAccount();
  const page = await openAs(browser, '/audit');
  await expect(page.getByRole('link', { name: 'Sign in with Keycloak' })).toBeVisible();
  await expectAccessible(page, 'Sign in');
  await page.getByRole('button', { name: 'Sign in with a password instead' }).click();
  await expect(page.getByLabel('Email')).toBeFocused();
  await expectAccessible(page, 'Sign in with a password');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByLabel('Password').press('Enter');
  await expect(
    page.getByText('signed in with the password of an emergency account').first(),
  ).toBeVisible();
});
