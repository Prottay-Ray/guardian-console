import { expect, test } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';

test('says why an earlier version cannot run now, and lets it run once that is solved', async ({
  page,
}) => {
  const api = new TestApi(page);
  const retired = await api.createService(unique('retired'));
  const current = await api.createService(unique('current'));
  const first = await api.createFinalized(unique('Back'), flowFor(retired.id));
  await api.publish(first, 'Development');
  const second = await api.finalizeNext(first, flowFor(current.id));
  const { settings } = await api.send<{ settings: { id: number; revision: number }[] }>(
    'GET',
    `/flows/${first.flowId}`,
  );
  const { id: environmentId } = await api.environment('Development');
  await api.send(
    'PUT',
    `/flows/${first.flowId}/environments/${environmentId}/settings/${settings[0]?.id}`,
    {
      versionId: second.id,
      audienceIds: [],
      enabled: true,
      enforcementMode: 'MONITOR',
      revision: settings[0]?.revision,
    },
  );
  await api.send('PATCH', `/services/${retired.id}`, { status: 'INACTIVE', evenIfDelivered: true });

  await page.goto(`/flows/${first.flowId}?tab=history`);
  await page
    .getByRole('button', { name: /^Go back to this: version 1/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  const publish = dialog.getByRole('button', { name: 'Publish to Development' });
  await publish.click();
  await expect(dialog.getByText('This version cannot run now.')).toBeVisible();
  await expect(dialog.getByRole('alert')).toContainText(
    /Create booking, .*Complete booking: The service is switched off\. Activate it/,
  );
  await api.send('PATCH', `/services/${retired.id}`, { status: 'ACTIVE' });
  await publish.click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('tab', { name: 'Environments' }).click();
  await expect(page.getByRole('table', { name: 'Settings in Development' })).toContainText(
    'Version 1',
  );
});
