import { expect, test } from '@playwright/test';
import type { Environment, Flow } from '../src/api/types';
import { flowFor, TestApi, unique } from './support/api';
import { signInAs } from './support/sign-in';

test('a protected staging environment has the rules of Production', async ({ page, browser }) => {
  const api = new TestApi(page);
  const name = unique('Rehearsal');
  const { id: projectId } = await api.send<{ id: number }>('POST', '/projects', {
    name: unique('Project'),
  });
  const service = await api.createService(unique('service'), projectId);
  const version = await api.createFinalized(unique('Flow'), flowFor(service.id), projectId);
  const [editor, manager] = [
    await api.createMember('An editor'),
    await api.createMember('A manager'),
  ];
  await api.giveAccess(`/projects/${projectId}`, editor.user, 'EDITOR');
  await api.giveAccess(`/projects/${projectId}`, manager.user, 'MANAGER');
  const flowPage = `/flows/${version.flowId}?tab=environments`;
  const publish = `Publish to ${name}`;

  await page.goto('/environments');
  await page.getByRole('button', { name: 'Add staging environment' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill(name);
  await page.getByRole('switch', { name: 'Protect it like Production' }).click();
  await page.getByRole('button', { name: 'Add environment', exact: true }).click();
  await expect(page.getByRole('row', { name })).toContainText('Protected');
  const { items } = await api.send<{ items: Environment[] }>('GET', '/environments');
  const environment = items.find((it) => it.name === name);

  try {
    const asEditor = await signInAs(browser, editor);
    await asEditor.goto(flowPage);
    await expect(asEditor.getByRole('button', { name: 'Publish to Development' })).toBeVisible();
    await expect(asEditor.getByRole('button', { name: publish })).toBeHidden();
    await asEditor.context().close();

    const asManager = await signInAs(browser, manager);
    await asManager.goto(flowPage);
    await asManager.getByRole('button', { name: publish }).click();
    const dialog = asManager.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Review changes' }).click();
    await dialog.getByRole('button', { name: publish }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(asManager.getByRole('table', { name: `Settings in ${name}` })).toContainText(
      'Version 1',
    );
    await asManager.context().close();
  } finally {
    // The other tests must not meet it. It was used, so it can only be switched off.
    const flow = await api.send<Flow>('GET', `/flows/${version.flowId}`);
    for (const { id, environmentId, revision } of flow.settings) {
      const path = `/flows/${flow.id}/environments/${environmentId}/settings/${id}/remove`;
      await api.send('POST', path, { revision });
    }
    await api.send('PATCH', `/environments/${environment?.id}`, { status: 'INACTIVE' });
  }
});
