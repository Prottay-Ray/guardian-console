import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './support/accessible';
import { adminAccount } from './support/admin';
import { TestProgram } from './support/agent-program';
import { flowFor, TestApi, unique } from './support/api';
import { signInAs } from './support/sign-in';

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
    await page.getByLabel('Name', { exact: true }).fill(name);
    await page.getByRole('radio', { name: /save drafts and publish/ }).check();
    await page.getByRole('radio', { name: /^All my flows/ }).check();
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

test('somebody with a single flow gives a program only this flow', async ({ page, browser }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('single'));
  const name = unique('Single');
  const shared = await api.createFinalized(name, flowFor(service.id));
  const other = await api.createFinalized(unique('Hidden'), flowFor(service.id));
  const member = await api.createMember(unique('Sam'));
  await api.giveAccess(`/flows/${shared.flowId}`, member.user, 'VIEWER');
  const guest = await signInAs(browser, member);
  const program = await TestProgram.start(page, unique('Robot'));
  await guest.goto(program.signInAddress());
  const flow = guest.getByRole('checkbox', { name: new RegExp(`^${name}`) });
  // The only thing there is, so it is chosen already. Without it, nothing can be allowed.
  await expect(flow).toBeChecked();
  await expect(guest.getByRole('checkbox', { name: /audit log/ })).toHaveCount(0);
  await flow.uncheck();
  const allowed = guest.getByRole('button', { name: 'Allow', exact: true });
  await expect(allowed).toHaveAttribute('aria-disabled', 'true');
  await expect(allowed).toHaveAccessibleDescription('First choose what it can reach.');
  await guest.getByLabel('Name', { exact: true }).press('Enter');
  await expect(allowed).toBeVisible();
  await expectAccessible(guest, 'a program without a choice');
  await flow.check();
  await allowed.click();
  await expect(guest.getByRole('heading', { name: 'Back in the program' })).toBeVisible();

  const agent = await program.connect();
  await agent.call('explain_flow', { flowId: shared.flowId });
  await expect(agent.call('explain_flow', { flowId: other.flowId })).rejects.toThrow(/NOT_FOUND/);
  await guest.goto('/agent-tokens');
  await expect(guest.getByRole('listitem').filter({ hasText: name })).toContainText(/ in /);
  await guest.context().close();
  program.stop();
});

test('a program that only asks to read can get the audit log too', async ({ page }) => {
  const program = await TestProgram.start(page, unique('Robot'));
  await page.goto(program.signInAddress('guardian:read'));
  await page.getByLabel('Name', { exact: true }).fill(unique('Auditor'));
  const choice = page.getByRole('checkbox', { name: /^Also read the audit log/ });
  await expect(choice).not.toBeChecked();
  await choice.press('Space');
  await expect(choice).toBeChecked();
  await page.getByRole('radio', { name: /^All my flows/ }).check();
  await expectAccessible(page, 'a program that may read the audit log');
  await allow(page);
  const agent = await program.connect();
  const { items } = await agent.call<{ items: unknown[] }>('read_audit_log', {
    action: ['AGENT_TOKEN_CREATED'],
  });
  expect(items.length).toBeGreaterThan(0);
  program.stop();
});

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
