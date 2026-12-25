import { expect, test } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';

test('an auditor finds out what someone was given, and what happened to a flow', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('audited'));
  const version = await api.createFinalized(unique('Audited'), flowFor(service.id));
  await api.publish(version, 'Production');
  const name = unique('Nora');
  const { user } = await api.createMember(name);
  await api.giveAccess(`/flows/${version.flowId}`, user, 'EDITOR');
  const { name: flowName } = await api.send<{ name: string }>('GET', `/flows/${version.flowId}`);

  await page.goto('/users');
  await page.getByRole('button', { name }).click();
  await page.getByRole('link', { name: `Everything about ${name} in the audit log` }).click();
  const log = page.getByRole('table', { name: 'Audit log' });
  await expect(page.getByRole('combobox', { name: 'Person' })).toContainText(name);
  await expect(log).toContainText(`gave ${name} Editor access to the flow ${flowName}`);
  await expect(log).toContainText(`${name} set their password with a link`);

  await log.getByRole('link', { name: flowName }).click();
  await page.getByRole('tab', { name: 'History' }).click();
  await page.getByRole('link', { name: 'Everything about this flow in the audit log' }).click();
  await expect(page.getByText(`Only entries about the flow ${flowName}`)).toBeVisible();
  await expect(log).toContainText(`published version 1 of the flow ${flowName} to Production`);
  await expect(log).toContainText(`finalized version 1 of the flow ${flowName}`);
  await page.getByRole('combobox', { name: 'What happened' }).click();
  await page.getByRole('option', { name: 'What runs where' }).click();
  await expect(log).not.toContainText('finalized');
  await expect(log).toContainText('published');
});
