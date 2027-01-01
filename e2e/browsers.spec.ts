import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { flowFor, TestApi, unique } from './support/api';

/* What browsers do in their own way, and no other test would notice. */

test('a copied text can be pasted', { tag: '@every-browser' }, async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('copied'));
  const { id: environmentId } = await api.environment('Development');
  await api.send('POST', `/services/${service.id}/credentials`, { environmentId });
  await page.goto(`/services/${service.id}`);
  await page.getByRole('button', { name: /^Set up the SDK/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Copy settings' }).click();
  // The browser writes to the clipboard in its own time.
  await expect(dialog.getByTitle('Copied')).toBeVisible();
  await dialog.getByLabel('Address of guardian-server').fill('');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(dialog.getByLabel('Address of guardian-server')).toHaveValue(
    new RegExp(`service-name=${service.name}`),
  );
});

test('the audit log can be limited to some days', { tag: '@every-browser' }, async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('days'));
  const version = await api.createFinalized(unique('Days'), flowFor(service.id));
  await page.goto(`/audit?flow=${version.flowId}`);
  const log = page.getByRole('table', { name: 'Audit log' });
  await expect(log).toContainText('finalized version 1');
  await page.getByLabel('To', { exact: true }).fill('2020-01-31');
  await expect(page).toHaveURL(/to=2020-01-31/);
  await expect(log).toBeHidden();
  await page.getByLabel('To', { exact: true }).fill('');
  await expect(log).toContainText('finalized version 1');
});

test('a version can be exported as a file', { tag: '@every-browser' }, async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('file'));
  const name = unique('Flow file');
  const version = await api.createFinalized(name, flowFor(service.id));
  await page.goto(`/flows/${version.flowId}/versions/${version.id}`);
  await page.getByRole('button', { name: 'Actions for version 1' }).click();
  await page.getByRole('menuitem', { name: 'Export as a file' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export version 1 as a file' });
  await expect(dialog).toContainText('src/test/resources/flows/');
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${name.toLowerCase().replace(/ /g, '-')}.json`);
  const text = await readFile(await file.path(), 'utf8');
  // The SDK and a pull request compare it byte for byte, so nothing may format it again.
  const original = await page.request.get(
    `/api/v1/flows/${version.flowId}/versions/${version.id}/file`,
  );
  expect(text).toBe(await original.text());
  expect(JSON.parse(text)).toMatchObject({ formatVersion: 1, name, version: 1 });
  await expect(dialog).toBeHidden();
});

test.describe('in India, with a German browser', () => {
  test.use({ timezoneId: 'Asia/Kolkata', locale: 'de-DE' });

  test('times have one English format', { tag: '@every-browser' }, async ({ page }) => {
    await new TestApi(page).createService(unique('times'));
    await page.goto('/audit');
    const time = page.getByRole('table', { name: 'Audit log' }).locator('time').first();
    // Calcutta is the older name of the same zone, which some browsers still use.
    await expect(time).toHaveText(
      /^\d{1,2}\s[A-Z][a-z]{2}\s\d{4}, \d{1,2}:\d{2}:\d{2}\s[AP]M\sIST \(Asia\/(Kolkata|Calcutta), .+\sUTC\)$/,
    );
    await expect(page.getByLabel('From', { exact: true })).toHaveAccessibleDescription(
      /^Days in your time zone, IST \(Asia\/(Kolkata|Calcutta)\)$/,
    );
  });
});
