import { expect, test } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';

/* What browsers do in their own way, and no other test would notice. */

test('a copied text can be pasted', { tag: '@every-browser' }, async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('copied'));
  const { id: environmentId } = await api.environment('Development');
  await api.send('POST', `/services/${service.id}/credentials`, { environmentId });
  await page.goto(`/services/${service.id}`);
  await page.getByRole('button', { name: /^Configuration/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Copy settings' }).click();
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
