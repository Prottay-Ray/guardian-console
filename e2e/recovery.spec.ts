import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { adminAccount } from './support/admin';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';

async function signIn(scope: Page | Locator): Promise<void> {
  const { email, password } = adminAccount();
  await scope.getByLabel('Email').fill(email);
  await scope.getByLabel('Password').fill(password);
  await scope.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('when saving goes wrong', () => {
  test('two tabs with different changes can keep either copy', async ({ page, context }) => {
    const api = new TestApi(page);
    const service = await api.createService(unique('service'));
    const { session } = await api.createDraft(unique('Two tabs'), flowFor(service.id));
    const url = `/editor/${session.id}`;
    const other = await context.newPage();
    const [first, second] = [new Builder(page), new Builder(other)];
    await page.goto(url);
    await other.goto(url);

    await second.select('Create booking');
    await second.field('Name').fill('Changed elsewhere');
    await expect(other.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();

    await first.select('Create booking');
    await first.field('Name').fill('Changed here');
    const dialog = page.getByRole('dialog', { name: /changed in another tab/ });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Load the other copy' }).click();
    await expect(first.stage('Changed elsewhere')).toBeVisible();

    await first.field('Name').fill('Changed again');
    await expect(page.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();
    await second.field('Name').fill('Second try');
    await other.getByRole('button', { name: 'Keep this copy' }).click();
    await expect(other.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();
    await page.reload();
    await expect(first.stage('Second try')).toBeVisible();
  });

  test('changes made without a connection are saved once it is back', async ({ page, context }) => {
    const api = new TestApi(page);
    const service = await api.createService(unique('service'));
    const { session } = await api.createDraft(unique('Offline'), flowFor(service.id));
    const builder = new Builder(page);
    await page.goto(`/editor/${session.id}`);
    await builder.select('Create booking');

    await context.setOffline(true);
    await builder.field('Name').fill('Offline change');
    await expect(page.getByRole('status').filter({ hasText: 'Not saved' })).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();
    await page.reload();
    await expect(builder.stage('Offline change')).toBeVisible();
  });

  test(
    'being signed out while editing loses nothing',
    { tag: '@every-browser' },
    async ({ browser }) => {
      // Its own session, so the other tests stay signed in.
      const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const page = await context.newPage();
      await page.goto('/flows');
      await signIn(page);
      await expect(page.getByRole('heading', { name: 'Flows', exact: true })).toBeVisible();
      const api = new TestApi(page);
      const service = await api.createService(unique('service'));
      const { session } = await api.createDraft(unique('Signed out'), flowFor(service.id));
      const builder = new Builder(page);
      await page.goto(`/editor/${session.id}`);
      await builder.select('Create booking');

      await context.clearCookies();
      await builder.field('Name').fill('Typed while signed out');
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByLabel('Password')).toBeVisible();
      await signIn(dialog);
      await expect(page.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();
      await page.reload();
      await expect(builder.stage('Typed while signed out')).toBeVisible();
      await context.close();
    },
  );

  test('leaving with changes that are not in a draft asks first', async ({ page }) => {
    const api = new TestApi(page);
    const service = await api.createService(unique('service'));
    const name = unique('Leaving');
    const { session } = await api.createDraft(name, flowFor(service.id));
    const builder = new Builder(page);
    await page.goto(`/editor/${session.id}`);
    await builder.select('Create booking');
    await builder.field('Name').fill('Not in a draft');
    await page.getByRole('link', { name: `Back to ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Stay' }).click();
    await expect(builder.field('Name')).toHaveValue('Not in a draft');

    await expect(page.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();
    await page.getByRole('link', { name: `Back to ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Leave', exact: true }).click();
    await page.getByRole('link', { name: 'Continue editing' }).first().click();
    await expect(builder.stage('Not in a draft')).toBeVisible();

    await page.getByRole('link', { name: `Back to ${name}` }).click();
    await page.getByRole('button', { name: 'Save draft and leave' }).click();
    await expect(page.getByRole('button', { name: 'Edit version 1' })).toBeVisible();
  });

  test('leaving can discard the changes', async ({ page }) => {
    const api = new TestApi(page);
    const service = await api.createService(unique('service'));
    const name = unique('Discarding');
    const { session } = await api.createDraft(name, flowFor(service.id));
    const builder = new Builder(page);
    await page.goto(`/editor/${session.id}`);
    await builder.select('Create booking');
    await builder.field('Name').fill('Nobody wants this');
    // At once, while the change is still on its way to the server.
    await page.getByRole('link', { name: `Back to ${name}` }).click();
    await page.getByRole('button', { name: 'Discard changes and leave' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Continue editing' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Edit version 1' }).click();
    await expect(builder.stage('Create booking')).toBeVisible();
    await expect(builder.stage('Nobody wants this')).toHaveCount(0);
  });

  test('every way out of the editor asks first', async ({ browser }) => {
    // Signing out ends the session, so this test has one of its own.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto('/sign-in');
    await signIn(page);
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
    const api = new TestApi(page);
    const service = await api.createService(unique('service'));
    const name = unique('Ways out');
    const { session } = await api.createDraft(name, flowFor(service.id));
    const builder = new Builder(page);
    await page.goto(`/editor/${session.id}`);
    await builder.select('Create booking');
    await builder.field('Name').fill('Not in a draft');
    await expect(page.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();

    const dialog = page.getByRole('dialog', { name: 'Leave without saving a draft?' });
    const stay = async () => {
      await dialog.getByRole('button', { name: 'Stay' }).click();
      await expect(dialog).toBeHidden();
      await expect(builder.stage('Not in a draft')).toBeVisible();
    };
    await page.getByRole('link', { name: 'Guardian' }).click();
    await stay();
    await page.getByRole('link', { name, exact: true }).click();
    await stay();
    const account = page.getByRole('button', { name: /Administrator/ });
    await account.click();
    await page.getByRole('menuitem', { name: 'Your account' }).click();
    await stay();
    await account.click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await stay();

    await account.click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await dialog.getByRole('button', { name: 'Save draft and leave' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

    // Without changes nothing asks.
    await signIn(page);
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
    await page.goto(`/editor/${session.id}`);
    await expect(builder.stage('Not in a draft')).toBeVisible();
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Edit version 1' })).toBeVisible();
    await page.getByRole('link', { name: 'Guardian' }).click();
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
    await context.close();
  });

  test(
    'a newer version stops the older editing session',
    { tag: '@every-browser' },
    async ({ page }) => {
      const api = new TestApi(page);
      const service = await api.createService(unique('service'));
      const { session, version } = await api.createDraft(unique('Stale'), flowFor(service.id));
      await api.send('POST', `/editor-sessions/${session.id}/finalize`, { editRevision: 1 });
      const open = await api.send<{ id: string }>('POST', '/editor-sessions', {
        flowId: version.flowId,
      });
      const builder = new Builder(page);
      await page.goto(`/editor/${open.id}`);
      await builder.select('Create booking');

      const newer = await api.send<{ id: string; editRevision: number }>(
        'POST',
        '/editor-sessions',
        {
          flowId: version.flowId,
        },
      );
      await api.send('POST', `/editor-sessions/${newer.id}/save`, {
        editRevision: newer.editRevision,
      });

      await builder.field('Name').fill('Too late');
      // Nobody has to press Save draft, because the automatic saving finds out.
      const dialog = page.getByRole('dialog', { name: /has changed since you started/ });
      await expect(dialog).toBeVisible();
      const download = page.waitForEvent('download');
      await dialog.getByRole('button', { name: 'Download my copy' }).click();
      const file = await download;
      expect(file.suggestedFilename()).toMatch(/^stale-.*\.json$/);
      expect(await readFile(await file.path(), 'utf8')).toContain('"name": "Too late"');
      await dialog.getByRole('button', { name: 'Edit the newest version' }).click();
      await expect(builder.stage('Create booking')).toBeVisible();
      await expect(page.getByText('Draft version 2')).toBeVisible();

      // The changes that came too late can still be found until they are discarded.
      await page.getByRole('link', { name: /^Back to/ }).click();
      await expect(page.getByRole('button', { name: 'Edit version 2' })).toBeEnabled();
      await expect(page.getByText(/can no longer be saved/)).toBeVisible();
      await page.getByRole('button', { name: 'Discard changes' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Discard changes' }).click();
      await expect(page.getByText(/can no longer be saved/)).toBeHidden();
    },
  );

  test('changes to a deleted flow can still be found, opened and discarded', async ({ page }) => {
    const api = new TestApi(page);
    const service = await api.createService(unique('service'));
    const name = unique('Deleted');
    const { session, version } = await api.createDraft(name, flowFor(service.id));
    const builder = new Builder(page);
    await page.goto(`/editor/${session.id}`);
    await builder.select('Create booking');
    await builder.field('Name').fill('Not in a draft');
    await expect(page.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();
    await api.send('DELETE', `/flows/${version.flowId}/versions/${version.id}`);

    // It is noticed while editing.
    const dialog = page.getByRole('dialog', { name: 'This flow was deleted' });
    await builder.field('Name').fill('Too late');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button')).toHaveText(['Download my copy', 'Go to flows']);
    await dialog.getByRole('button', { name: 'Go to flows' }).click();

    // And it can be found again later.
    const notice = page.getByText(`${name} was deleted`);
    await expect(notice).toBeVisible();
    // Only the newest are shown at first, and other tests leave some behind meanwhile.
    const filter = page.getByRole('searchbox', { name: 'Filter by name' });
    await filter.fill(name);
    await expect(page).toHaveURL(new RegExp(`q=${name}`));
    await page.reload();
    const row = notice.locator('..');
    await row.getByRole('link', { name: 'Open changes' }).click();
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download my copy' }).click();
    expect((await download).suggestedFilename()).toMatch(/^deleted-.*\.json$/);
    await dialog.getByRole('button', { name: 'Go to flows' }).click();
    await filter.fill(name);
    await row.getByRole('button', { name: 'Discard changes' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Discard changes' }).click();
    await expect(notice).toBeHidden();
  });
});
