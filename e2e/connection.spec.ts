import { expect, test } from '@playwright/test';
import { flowFor, LONGEST_START_MS, TestApi, unique } from './support/api';
import { SdkInstance } from './support/sdk';

test('connects a service, and follows a version until its instances have it', async ({ page }) => {
  // Waits several times until the page asks the server again.
  test.setTimeout(90_000 + LONGEST_START_MS);
  const api = new TestApi(page);
  await api.untilVersionsStart();
  const service = await api.createService(unique('sdk'));
  const version = await api.createFinalized(unique('Rollout'), flowFor(service.id));
  await page.goto(`/services/${service.id}`);
  const development = page.getByRole('region', { name: 'Development' });
  await development.getByRole('button', { name: /^Generate credential/ }).click();
  const dialog = page.getByRole('dialog');
  const check = dialog.getByRole('status').filter({ hasText: /connect/i });
  await expect(check).toHaveText(/^Waiting for the service/);
  // Nobody finds the answer when it is below the visible part.
  await expect(check).toBeInViewport({ ratio: 1 });

  // Only what the dialog shows, because that is all that people have.
  const shown = dialog.getByRole('group', { name: 'Settings' });
  // The address of the server arrives a moment after the dialog.
  await expect(shown).not.toContainText('guardian.example.com');
  const settings = await shown.innerText();
  const valueOf = (name: string) =>
    new RegExp(`guardian\\.${name}=(\\S+)`).exec(settings)?.[1] ?? '';
  const connection = {
    serverUrl: valueOf('server-url'),
    serviceName: valueOf('service-name'),
    credentialId: valueOf('credential-id'),
    secret: await dialog.getByLabel('Secret', { exact: true }).inputValue(),
  };
  const [first, second] = [new SdkInstance(connection), new SdkInstance(connection)];
  await Promise.all([first.pull(), second.pull()]);
  await expect(check).toHaveText(/^Connected\. 2 instances with credential/);
  // At 400 %, the line that stays must not take the room that the text needs.
  const size = page.viewportSize() ?? { width: 1440, height: 900 };
  await page.setViewportSize({ width: 320, height: 256 });
  const line = dialog.getByRole('group', { name: 'Line for the terminal' });
  await line.scrollIntoViewIfNeeded();
  await expect(line).toBeInViewport({ ratio: 0.9 });
  await page.setViewportSize(size);
  await dialog.getByLabel('I have stored the secret').check();
  await dialog.getByRole('button', { name: 'Done' }).click();
  // The page behind it knows as much as the dialog did.
  await expect(development.getByText('2 instances')).toBeVisible();

  await page.goto(`/flows/${version.flowId}?tab=environments`);
  await page.getByRole('button', { name: 'Publish to Development' }).click();
  await dialog.getByRole('button', { name: 'Publish to Development' }).click();
  await expect(dialog).toContainText('Version 1 waits: 0 of 2 instances are ready');
  await first.update();
  await expect(dialog).toContainText('Version 1 waits: 1 of 2 instances are ready');
  await second.update();
  await expect(dialog).toContainText('Version 1 has started: 0 of 2 instances use it so far');
  // The next request of an instance brings the start to it, and the one after that says so.
  await Promise.all([first.update(), second.update()]);
  await expect(dialog).toContainText('Version 1 is in use by all 2 connected instances');
  await dialog.getByRole('button', { name: 'Done' }).click();

  await page.goto(`/services/${service.id}`);
  await expect(development.getByText('2 instances')).toBeVisible();
  await development.getByRole('button', { name: /^Change allowed networks/ }).click();
  await dialog.getByLabel('Network 1', { exact: true }).fill('192.0.2.0/24');
  await dialog.getByRole('button', { name: 'Review change' }).click();
  await expect(dialog.getByText('This locks out all 2 connected instances:')).toBeVisible();
  await dialog.getByLabel('Lock out 2 instances').check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(development.getByText('192.0.2.0/24')).toBeVisible();
  await expect(first.pull()).rejects.toThrow(/^401/);
});
