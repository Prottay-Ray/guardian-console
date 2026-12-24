import { expect, test, type Browser, type Page } from '@playwright/test';
import type { AccessLevel } from '../src/api/types';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';

type Account = Awaited<ReturnType<TestApi['createMember']>>;

async function signInAs(browser: Browser, { email, password }: Account): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Flows' }).click();
  await expect(page.getByRole('heading', { name: 'Flows', exact: true })).toBeVisible();
  return page;
}

/** A project of its own, with one flow that runs in Development. */
async function prepare(api: TestApi) {
  const project = unique('Project');
  const { id: projectId } = await api.send<{ id: number }>('POST', '/projects', { name: project });
  const service = await api.createService(unique('service'), projectId);
  const flow = unique('Checkout');
  const version = await api.createFinalized(flow, flowFor(service.id), projectId);
  await api.publish(version, 'Development');
  return { project, projectId, service, flow, version, flowId: version.flowId };
}

const EXPECTED: Record<AccessLevel, { publish: string[]; tabs: string[]; canEdit: boolean }> = {
  VIEWER: {
    publish: [],
    tabs: ['Versions', 'History', 'Environments', 'Settings'],
    canEdit: false,
  },
  EDITOR: {
    publish: ['Publish to Development', 'Publish to Staging'],
    tabs: ['Versions', 'History', 'Environments', 'Settings'],
    canEdit: true,
  },
  MANAGER: {
    publish: ['Publish to Development', 'Publish to Staging', 'Publish to Production'],
    tabs: ['Versions', 'History', 'People', 'Environments', 'Settings'],
    canEdit: true,
  },
};

test('each access level sees what it can do', async ({ page, browser }) => {
  const api = new TestApi(page);
  const { project, projectId, flow, flowId } = await prepare(api);
  for (const level of ['VIEWER', 'EDITOR', 'MANAGER'] as const) {
    await test.step(level, async () => {
      const account = await api.createMember(`A ${level.toLowerCase()}`);
      await api.giveAccess(`/projects/${projectId}`, account.user, level);
      const guest = await signInAs(browser, account);
      const { publish, tabs, canEdit } = EXPECTED[level];
      await expect(guest.getByRole('link', { name: project })).toBeVisible();
      await expect(guest.getByRole('button', { name: 'New flow' })).toHaveCount(canEdit ? 1 : 0);
      await guest.getByRole('link', { name: flow }).click();
      await expect(guest.getByRole('table', { name: 'Versions' })).toBeVisible();
      await expect(guest).toHaveURL(new RegExp(`/flows/${flowId}$`));
      await guest.getByRole('tab', { name: 'Environments' }).click();
      await expect(guest.getByRole('table', { name: 'Settings in Development' })).toBeVisible();
      const publishButtons = guest.getByRole('button', { name: /^Publish to/ });
      await expect(publishButtons).toHaveCount(publish.length);
      const names = await publishButtons.evaluateAll((all) => all.map((it) => it.ariaLabel));
      expect(names).toEqual(publish);
      await expect(guest.getByRole('tab')).toHaveText(tabs);
      await guest.context().close();
    });
  }
});

test('someone who only has one flow works on it without its project', async ({ page, browser }) => {
  const api = new TestApi(page);
  const { project, flow, flowId, service } = await prepare(api);
  const account = await api.createMember('A guest');
  await api.giveAccess(`/flows/${flowId}`, account.user, 'EDITOR');
  const guest = await signInAs(browser, account);
  await expect(guest.getByRole('table', { name: 'Flows' }).getByRole('row')).toHaveCount(2);
  await expect(guest.getByRole('cell', { name: project })).toBeVisible();
  await expect(guest.getByRole('link', { name: project })).toHaveCount(0);
  await guest.getByRole('link', { name: flow }).click();
  await guest.getByRole('button', { name: 'New version' }).click();
  // The services of the project are there, although the project itself is not.
  const services = guest.getByRole('complementary', { name: 'Services' });
  await expect(services.getByRole('button', { name: service.name })).toBeVisible();
  await guest.context().close();
});

test('losing access while editing keeps the work on the screen', async ({ page, browser }) => {
  const api = new TestApi(page);
  const { flow, flowId } = await prepare(api);
  const account = await api.createMember('A guest');
  await api.giveAccess(`/flows/${flowId}`, account.user, 'EDITOR');
  const guest = await signInAs(browser, account);
  await guest.getByRole('link', { name: flow }).click();
  await guest.getByRole('button', { name: 'New version' }).click();
  const builder = new Builder(guest);
  await builder.select('Create booking');

  await api.giveAccess(`/flows/${flowId}`, account.user, 'VIEWER');
  await builder.field('Name').fill('First change');
  const denied = guest.getByRole('dialog', { name: 'You can only view this flow now' });
  await expect(denied).toBeVisible();
  await api.giveAccess(`/flows/${flowId}`, account.user, 'EDITOR');
  await denied.getByRole('button', { name: 'Try again' }).click();
  await expect(denied).toBeHidden();
  await expect(guest.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();

  await api.send('DELETE', `/flows/${flowId}/members/${account.user.id}`);
  await builder.field('Name').fill('Second change');
  const gone = guest.getByRole('dialog', { name: 'You no longer have access to this flow' });
  await expect(gone).toBeVisible();
  const download = guest.waitForEvent('download');
  await gone.getByRole('button', { name: 'Download my copy' }).click();
  await download;
  await gone.getByRole('button', { name: 'Go to flows' }).click();
  await expect(guest.getByText('You have no access to a flow yet')).toBeVisible();
  await guest.context().close();
});

test('a manager assigns a missing service from the problem about it', async ({ page }) => {
  const api = new TestApi(page);
  const { projectId, service, flowId } = await prepare(api);
  const other = await api.createService(unique('elsewhere'));
  await api.send('DELETE', `/projects/${await api.mainProject()}/services/${other.id}`);
  const session = await api.send<{ id: string; editRevision: number }>('POST', '/editor-sessions', {
    flowId,
  });
  const graph = flowFor(service.id);
  const [first, ...rest] = graph.stages;
  await api.send('PUT', `/editor-sessions/${session.id}/graph`, {
    editRevision: session.editRevision,
    graph: { ...graph, stages: [{ ...first, serviceId: other.id }, ...rest] },
  });
  await page.goto(`/editor/${session.id}`);
  await page.getByRole('button', { name: '1 problem', exact: true }).click();
  await page.getByRole('button', { name: /^Assign the service to/ }).click();
  await new Builder(page).expectNoProblems();
  const { items } = await api.send<{ items: { serviceId: number }[] }>(
    'GET',
    `/projects/${projectId}/services`,
  );
  expect(items.map((it) => it.serviceId)).toContain(other.id);
});
