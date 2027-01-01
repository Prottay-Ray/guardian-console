import { expect, test, type Page } from '@playwright/test';
import type { Project } from '../src/api/types';
import { bookingFlow } from '../src/test/booking-flow';
import { expectAccessible } from './support/accessible';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';

/** A finalized flow, and its file as "Export as a file" gives it. */
async function exportFlow(page: Page) {
  const api = new TestApi(page);
  const service = await api.createService(unique('service'));
  const graph = bookingFlow();
  const stages = graph.stages.map((stage) => ({ ...stage, serviceId: service.id }));
  const name = unique('Exported');
  const version = await api.createFinalized(name, { ...graph, stages });
  const answer = await page.request.get(
    `/api/v1/flows/${version.flowId}/versions/${version.id}/file`,
  );
  return { api, service, name, version, text: await answer.text() };
}

const asFile = (text: string, name = 'booking.json') => ({
  name,
  mimeType: 'application/json',
  buffer: Buffer.from(text),
});

test('a downloaded flow comes back as a new one', { tag: '@every-browser' }, async ({ page }) => {
  const { text, name } = await exportFlow(page);
  const copy = unique('Copy');
  await page.goto('/projects/1');
  await page.getByRole('button', { name: 'Import' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import a flow' });
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByLabel('File').click();
  await (await chooser).setFiles(asFile(text.replace(name, copy)));
  await expect(dialog.getByText('booking.json')).toBeVisible();
  await dialog.getByRole('button', { name: 'Open in the editor' }).click();

  const builder = new Builder(page);
  await expect(page).toHaveURL(/\/editor\//);
  await expect(page.getByText(copy)).toBeVisible();
  await expect(builder.canvas.locator('.react-flow__node')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'No problems' })).toBeVisible();
  // Nothing is saved, so leaving asks first.
  await page.getByRole('link', { name: /flows/i }).first().click();
  const question = page.getByRole('dialog', { name: 'Leave without saving a draft?' });
  await question.getByRole('button', { name: 'Save draft and leave' }).click();
  await page.goto('/flows?q=' + encodeURIComponent(copy));
  await expect(page.getByRole('link', { name: copy })).toBeVisible();
});

test('a flow that is pasted opens in the editor', { tag: '@every-browser' }, async ({ page }) => {
  const { text, name } = await exportFlow(page);
  const copy = unique('Pasted');
  await page.goto('/projects/1');
  await page.getByRole('button', { name: 'Import' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import a flow' });
  await dialog.getByRole('radio', { name: 'Paste JSON' }).click();
  await dialog.getByLabel('JSON of the flow').fill(text.replace(name, copy));
  await expectAccessible(page, 'pasted JSON');
  await dialog.getByRole('button', { name: 'Open in the editor' }).click();
  await expect(page).toHaveURL(/\/editor\//);
  await expect(page.getByText(copy)).toBeVisible();
  await expect(new Builder(page).canvas.locator('.react-flow__node')).toHaveCount(5);
});

test(
  'an administrator sees all that is missing at once, and assigns the service',
  { tag: '@every-browser' },
  async ({ page }) => {
    const { api, service, text, name } = await exportFlow(page);
    const project = await api.send<Project>('POST', '/projects', { name: unique('Elsewhere') });
    const copy = unique('Moved');
    await page.goto('/flows');
    await page.getByRole('button', { name: 'Import' }).click();
    const dialog = page.getByRole('dialog', { name: 'Import a flow' });
    await dialog.getByRole('radio', { name: 'Paste JSON' }).click();
    const json = dialog.getByLabel('JSON of the flow');
    const open = dialog.getByRole('button', { name: 'Open in the editor' });
    await json.fill('{\n  "formatVersion": 1,\n  oops');
    await open.click();
    await expect(dialog.getByRole('alert')).toContainText('See line 3');
    await expect(dialog.getByText('Choose a project', { exact: true }).last()).toBeVisible();
    await expectAccessible(page, 'an import without a project');

    await json.fill(text.replace(name, copy));
    await dialog.getByRole('combobox', { name: 'Project' }).click();
    await page.keyboard.type(project.name);
    await page.getByRole('option', { name: project.name }).click();
    await open.click();
    const assign = dialog.getByRole('button', {
      name: `Assign it to the project (${service.name})`,
    });
    await expect(assign).toBeVisible();
    await expectAccessible(page, 'a service that can be assigned');
    await assign.press('Enter');
    const choice = dialog.getByRole('combobox', { name: service.name });
    await expect(choice).toContainText(service.name);
    await expect(choice).toBeFocused();
    await open.click();
    await expect(page).toHaveURL(/\/editor\//);
    await expect(page.getByText(copy)).toBeVisible();
    await expect(page.getByRole('button', { name: 'No problems' })).toBeVisible();
  },
);

test('a file with other services becomes the next version of a flow', async ({ page }) => {
  const { api, service, version, text, name } = await exportFlow(page);
  const target = await api.createFinalized(unique('Target'), flowFor(service.id));
  expect(target.flowId).not.toBe(version.flowId);
  await page.goto(`/flows/${target.flowId}`);
  await page.getByRole('button', { name: 'More actions for this flow' }).click();
  await page.getByRole('menuitem', { name: 'Import the next version' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import the next version' });
  const elsewhere = text.replaceAll(service.name, 'service-of-another-installation');

  await dialog
    .getByLabel('File')
    .setInputFiles(asFile('{\n  "formatVersion": 1,\n  oops', 'a.json'));
  await dialog.getByRole('button', { name: 'Open in the editor' }).click();
  await expect(dialog.getByRole('alert')).toContainText('See line 3');
  const wrong = elsewhere.replace('"ttlMs"', '"timeToLive"');
  await dialog.getByLabel('File').setInputFiles(asFile(wrong, 'b.json'));
  await dialog.getByRole('button', { name: 'Open in the editor' }).click();
  await expect(dialog.getByRole('alert')).toContainText('timeToLive is not a known field.');
  await expectAccessible(page, 'a wrong file');

  await dialog.getByLabel('File').setInputFiles(asFile(elsewhere, 'c.json'));
  await dialog.getByRole('button', { name: 'Open in the editor' }).click();
  await dialog.getByRole('combobox', { name: 'service-of-another-installation' }).click();
  await page.getByRole('option', { name: service.name }).click();
  await expectAccessible(page, 'a choice of services');
  await dialog.getByRole('button', { name: 'Open in the editor' }).click();

  const builder = new Builder(page);
  await expect(builder.canvas.locator('.react-flow__node')).toHaveCount(5);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('status').filter({ hasText: /saved/i })).toBeVisible();
  await page.goto(`/flows/${target.flowId}?tab=versions`);
  await expect(page.getByRole('row', { name: /^Version 2/ })).toContainText('Draft');
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(name);
});
