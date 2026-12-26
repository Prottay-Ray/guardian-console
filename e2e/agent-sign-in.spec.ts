import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './support/accessible';
import { adminAccount } from './support/admin';
import { TestProgram } from './support/agent-program';
import { unique } from './support/api';

/** The server only asks for the password when the sign-in was a while ago. */
async function allow(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  const password = page.getByRole('dialog', { name: 'Confirm your password' });
  const back = page.getByRole('heading', { name: 'Back in the program' });
  await expect(back.or(password)).toBeVisible();
  if (await password.isVisible()) {
    await password.getByLabel('Password').fill(adminAccount().password);
    await password.getByRole('button', { name: 'Confirm' }).click();
  }
  await expect(back).toBeVisible();
}

test(
  'a program signs in with the browser, works, and is revoked',
  { tag: '@every-browser' },
  async ({ page }) => {
    const clientName = unique('Robot');
    const program = await TestProgram.start(page, clientName);
    await page.goto(program.signInAddress());
    await expect(page).toHaveURL(/\/connect-agent\?request=/);
    await expect(page.getByText(/A program that calls itself/)).toContainText(clientName);
    await expect(page.getByText(/a program on this computer/)).toBeVisible();
    await expectAccessible(page, 'a program that asks');
    const request = page.url();
    const name = unique('Laptop');
    await page.getByLabel('Name').fill(name);
    await page.getByRole('radio', { name: /save drafts and publish/ }).check();
    await page.getByRole('radio', { name: /^All my projects/ }).check();
    await allow(page);

    const agent = await program.connect();
    expect(await agent.status()).toBe(200);
    // The answer counts once, and the way back does not lead to it.
    await page.goto(request);
    await expect(page.getByRole('heading', { name: 'This request has ended' })).toBeVisible();
    await expectAccessible(page, 'a request that has ended');

    await page.getByRole('link', { name: 'Go to agent tokens' }).click();
    const row = page.getByRole('row', { name: new RegExp(`^${name}`) });
    await expect(row).toContainText(`calls itself “${clientName}”`);
    await row.getByRole('button', { name: `Revoke ${name}` }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(page.getByText(`${name} revoked`)).toBeVisible();
    await expect(row).toHaveCount(0);
    expect(await agent.status()).toBe(401);
    program.stop();
  },
);

test('somebody signs in first, and then does not allow a program', async ({ page, browser }) => {
  const program = await TestProgram.start(page, 'Claude Code');
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const guest = await context.newPage();
  await guest.goto(program.signInAddress('guardian:read'));
  await guest.getByLabel('Email').fill(adminAccount().email);
  await guest.getByLabel('Password').fill(adminAccount().password);
  await guest.getByRole('button', { name: 'Sign in' }).click();
  await expect(guest.getByText(/It did not ask for more/)).toBeVisible();
  await guest.getByRole('button', { name: 'Do not allow' }).click();
  await expect(guest.getByRole('heading', { name: 'Back in the program' })).toBeVisible();
  const answer = await program.result();
  expect(answer.get('error')).toBe('access_denied');
  expect(answer.has('code')).toBe(false);
  await context.close();
  program.stop();
});
