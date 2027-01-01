import { expect, test, type Locator, type Page as BrowserPage } from '@playwright/test';
import type { AuditEvent, FlowGraph, FlowVersion, Page, Project } from '../src/api/types';
import { expectAccessible } from './support/accessible';
import { adminAccount } from './support/admin';
import { TestAgent } from './support/agent';
import { flowFor, TestApi, unique } from './support/api';
import { signInAs } from './support/sign-in';

/** Creates a token in the page that is open, and returns an agent that uses it. */
async function createToken(
  page: BrowserPage,
  name: string,
  choose: (dialog: Locator) => Promise<void> = (dialog) =>
    dialog.getByRole('radio', { name: /^All my flows/ }).check(),
): Promise<TestAgent> {
  await page.getByRole('button', { name: 'Create token' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByRole('radio', { name: /save drafts and publish/ }).check();
  await choose(dialog);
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

  await page.getByRole('link', { name: `Changes by ${name}` }).click();
  const log = page.getByRole('table', { name: 'Audit log' });
  await expect(log).toContainText(`The coding agent ${name} of`);
  await expect(log).toContainText(`published version 2 of the flow ${flow} to Development`);
  await expect(page.getByText(`Only what the coding agent ${name} changed.`)).toBeVisible();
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

test('a token for one project and one flow reaches nothing else', async ({ page }) => {
  const api = new TestApi(page);
  const { id: projectId } = await api.send<Project>('POST', '/projects', {
    name: unique('Payments'),
  });
  const service = await api.createService(unique('limited'));
  await api.send('PUT', `/projects/${projectId}/services/${service.id}`);
  const inProject = await api.createFinalized(unique('Pay'), flowFor(service.id), projectId);
  const name = unique('Booking');
  const single = await api.createFinalized(name, flowFor(service.id));
  const other = await api.createFinalized(unique('Other'), flowFor(service.id));

  await page.goto('/agent-tokens');
  const token = unique('Limited');
  const agent = await createToken(page, token, async (dialog) => {
    const search = dialog.getByRole('searchbox', { name: 'Search projects and flows' });
    const { name: projectName } = await api.send<Project>('GET', `/projects/${projectId}`);
    await search.fill(projectName);
    await dialog.getByRole('checkbox', { name: projectName, exact: true }).check();
    await dialog.getByRole('button', { name: `Flows of ${projectName}` }).click();
    const included = dialog.getByRole('group', { name: `Flows of ${projectName}` });
    await expect(included.getByRole('checkbox')).toBeChecked();
    await expect(included.getByText(/^All of them are included/)).toBeVisible();
    await search.fill(name);
    await search.press('Enter');
    await dialog.getByRole('checkbox', { name: new RegExp(`^${name}`) }).check();
    await expect(dialog.getByText('Chosen: 1 project and 1 single flow')).toBeVisible();
  });
  await agent.call('explain_flow', { flowId: inProject.flowId });
  await agent.call('explain_flow', { flowId: single.flowId });
  await expect(agent.call('explain_flow', { flowId: other.flowId })).rejects.toThrow(/NOT_FOUND/);
  await page.getByRole('checkbox', { name: /^I have connected/ }).check();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('row', { name: token })).toContainText(`${name} in Main`);

  await page.goto('/audit');
  const created = page.getByRole('row', { name: new RegExp(`created the agent token ${token}`) });
  await expect(created.getByRole('link', { name })).toBeVisible();

  await page.goto('/agent-tokens');
  await page.getByRole('button', { name: `Revoke ${token}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
  await expect(page.getByRole('row', { name: token })).toHaveCount(0);
});

test('an administrator lets an agent read the audit log about one flow', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('logged'));
  const name = unique('Logged');
  const flow = await api.createFinalized(name, flowFor(service.id));
  const member = await api.createMember(unique('Lena'));
  await api.giveAccess(`/flows/${flow.flowId}`, member.user, 'VIEWER');
  await page.goto('/agent-tokens');
  const choose = async (dialog: Locator, readsAuditLog: boolean) => {
    const checkbox = dialog.getByRole('checkbox', { name: /^Also read the audit log/ });
    await expect(checkbox).not.toBeChecked();
    await checkbox.setChecked(readsAuditLog);
    await dialog.getByRole('searchbox').fill(name);
    await dialog.getByRole('checkbox', { name: new RegExp(`^${name}`) }).check();
    await expectAccessible(page, 'a token that reads the audit log');
  };
  const close = async () => {
    await page.getByRole('checkbox', { name: /^I have connected/ }).check();
    await page.getByRole('button', { name: 'Done' }).click();
  };
  const reader = unique('Auditor');
  const agent = await createToken(page, reader, (dialog) => choose(dialog, true));
  await close();
  const other = unique('Other');
  const without = await createToken(page, other, (dialog) => choose(dialog, false));
  await close();

  const { items } = await agent.call<Page<AuditEvent>>('read_audit_log', {});
  expect(items.map(({ action }) => action)).toContain('FLOW_MEMBER_SET');
  expect(items.every((it) => it.objectType === 'FLOW' && it.objectId === flow.flowId)).toBe(true);
  expect(JSON.stringify(items)).not.toContain(member.email);
  await expect(without.call('read_audit_log', {})).rejects.toThrow(/ACCESS_DENIED/);

  const mark = 'Can also read the audit log';
  await expect(page.getByRole('row', { name: reader })).toContainText(mark);
  await expect(page.getByRole('row', { name: other })).not.toContainText(mark);
  await page.goto('/agent-tokens?view=all');
  await expect(page.getByRole('row', { name: reader })).toContainText(mark);
  await page.goto('/audit');
  const entry = (token: string) =>
    page.getByRole('row', { name: new RegExp(`created the agent token ${token}`) });
  await expect(entry(reader)).toContainText('Can read the audit log: Yes');
  await expect(entry(other)).not.toContainText('Can read the audit log');
});

test('a member has a page for their own tokens only', async ({ page, browser }) => {
  const member = await new TestApi(page).createMember(unique('Mia'));
  const guest = await signInAs(browser, member);
  await guest.goto('/agent-tokens?view=all');
  await expect(guest.getByText('No agent tokens yet')).toBeVisible();
  await expect(guest.getByRole('tab')).toHaveCount(0);
  await guest.getByRole('button', { name: 'Create token' }).click();
  // Without access there is nothing to choose from, but "all" is still a decision of the person.
  await expect(guest.getByText(/do not have access to a project or flow yet/)).toBeVisible();
  await expect(guest.getByRole('radio', { name: /^All my flows/ })).not.toBeChecked();
  await expect(guest.getByRole('checkbox', { name: /audit log/ })).toHaveCount(0);
  await expect(guest.getByRole('button', { name: 'Create token' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await guest.context().close();
});
