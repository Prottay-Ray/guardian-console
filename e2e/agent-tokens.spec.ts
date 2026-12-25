import { expect, test, type Page } from '@playwright/test';
import type { FlowGraph, FlowVersion } from '../src/api/types';
import { adminAccount } from './support/admin';
import { TestAgent } from './support/agent';
import { flowFor, TestApi, unique } from './support/api';
import { signInAs } from './support/sign-in';

/** Creates a token in the page that is open, and returns an agent that uses it. */
async function createToken(page: Page, name: string): Promise<TestAgent> {
  await page.getByRole('button', { name: 'Create token' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('radio', { name: /save drafts and publish/ }).check();
  await dialog.getByRole('radio', { name: /^All my projects/ }).check();
  await dialog.getByRole('button', { name: 'Create token' }).click();
  // The server only asks for the password when the sign-in was a while ago.
  const connect = page.getByRole('dialog', { name: `Connect ${name}` });
  const password = page.getByRole('dialog', { name: 'Confirm your password' });
  await expect(connect.or(password)).toBeVisible();
  if (await password.isVisible()) {
    await password.getByLabel('Password').fill(adminAccount().password);
    await password.getByRole('button', { name: 'Confirm' }).click();
  }
  const token = await connect.getByLabel('Token', { exact: true }).inputValue();
  await connect.getByRole('tab', { name: 'Another agent' }).click();
  const url = await connect.getByRole('group', { name: 'Address' }).innerText();
  await connect.getByRole('tab', { name: 'Claude Code' }).click();
  await expect(connect.getByRole('group', { name: 'Command for Claude Code' })).toContainText(url);
  expect(await connect.getByRole('tabpanel').innerText()).not.toContain(token);
  return new TestAgent(url, token);
}

test('somebody connects an agent, sees what it did and revokes it', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('agent'));
  const flow = unique('Agent flow');
  const first = await api.createFinalized(flow, flowFor(service.id));
  await page.goto('/projects');
  await page.getByRole('button', { name: /Administrator/ }).click();
  await page.getByRole('menuitem', { name: 'Agent tokens' }).click();

  const name = unique('Claude');
  // The first answer is the one after a long day, so the page has to ask for the password.
  await page.route(
    '**/api/v1/agent-tokens',
    (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/problem+json',
        json: { status: 403, code: 'REAUTHENTICATION_REQUIRED', title: 'Sign in again' },
      }),
    { times: 1 },
  );
  const agent = await createToken(page, name);
  const connect = page.getByRole('dialog', { name: `Connect ${name}` });
  await expect(connect.getByText(/^Waiting for your agent/)).toBeVisible();

  const { flowId } = first;
  const { graph } = await agent.call<{ graph: FlowGraph }>('explain_flow', { flowId });
  const { version } = await agent.call<{ version: FlowVersion }>('save_draft', {
    flowId,
    versionId: first.id,
    revision: first.revision,
    graph,
  });
  const { id: environmentId } = await api.environment('Development');
  await agent.call('publish_flow', {
    flowId,
    versionId: version.id,
    versionRevision: version.revision,
    environmentId,
    enforcementMode: 'MONITOR',
  });
  await expect(connect.getByText(/^Connected\./)).toBeVisible();
  await connect.getByRole('checkbox').check();
  await connect.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('link', { name: `Activity of ${name}` }).click();
  const log = page.getByRole('table', { name: 'Audit log' });
  await expect(log).toContainText(`The coding agent ${name} of`);
  await expect(log).toContainText(`published version 2 of the flow ${flow} to Development`);
  await expect(page.getByText(`Only what the coding agent ${name} did.`)).toBeVisible();
  await log.getByRole('link', { name: flow }).first().click();
  for (const tab of ['Versions', 'Environments', 'History']) {
    await page.getByRole('tab', { name: tab }).click();
    await expect(page.getByText(`The coding agent ${name} of`).first()).toBeVisible();
  }

  await page.getByRole('link', { name: 'Everything about this flow in the audit log' }).click();
  await log.getByRole('link', { name }).first().click();
  await expect(page.getByRole('tab', { name: 'Everybody’s', selected: true })).toBeVisible();
  const row = page.getByRole('row', { name });
  await expect(row).toHaveAttribute('aria-current', 'true');
  await row.getByRole('button', { name: `Revoke ${name}` }).click();
  expect(await agent.status()).toBe(200);
  const question = page.getByRole('alertdialog');
  await question.getByRole('button', { name: 'Revoke' }).click();
  await expect(question).toHaveCount(0);
  expect(await agent.status()).toBe(401);
});

test('a member has a page for their own tokens only', async ({ page, browser }) => {
  const member = await new TestApi(page).createMember(unique('Mia'));
  const guest = await signInAs(browser, member);
  await guest.goto('/agent-tokens?view=all');
  await expect(guest.getByText('No agent tokens yet')).toBeVisible();
  await expect(guest.getByRole('tab')).toHaveCount(0);
  await guest.getByRole('button', { name: 'Create token' }).click();
  // Without a project there is nothing to choose from.
  await expect(guest.getByRole('radio', { name: /^Only the projects/ })).toBeDisabled();
  await expect(guest.getByRole('radio', { name: /^All my projects/ })).toBeChecked();
  await guest.context().close();
});
