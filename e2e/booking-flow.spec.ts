import { expect, test } from '@playwright/test';
import { TestApi, unique } from './support/api';
import { Builder } from './support/builder';

test('builds, publishes, changes and restores a booking flow', async ({ page }) => {
  const api = new TestApi(page);
  const bookings = await api.createService(unique('bookings'));
  const payments = await api.createService(unique('payments'));
  const flowName = unique('Booking checkout');
  const builder = new Builder(page);

  await test.step('build five stages from an empty canvas', async () => {
    await page.goto('/flows');
    await page.getByRole('button', { name: 'New flow' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill(flowName);
    await page.getByRole('button', { name: 'Start building' }).click();

    await builder.addStage(bookings.name, 'Create booking', '/bookings');
    await builder.addStage(payments.name, 'Initiate payment', '/payments');
    await builder.addStage(payments.name, 'Process payment', '/payments/{id}/process');
    await builder.addStage(payments.name, 'Verify payment', '/payments/verify');
    await builder.addStage(bookings.name, 'Complete booking', '/bookings/complete');

    await builder.select('Create booking');
    await builder.keepContext('Browser cookie', '5', 'minutes');

    await builder.select('Initiate payment');
    await builder.keepContext('Redis', '15', 'minutes');
    await builder.addGroup('indexParams', 'booking_user', ['context.bookingId', 'context.userId']);

    await builder.select('Process payment');
    await builder.settings.getByRole('radio', { name: /^By lookup/ }).check();
    await builder.settings.getByRole('button', { name: 'Use “booking_user”' }).click();
    await expect(
      builder.settings.getByText('Matches the index set by Initiate payment'),
    ).toBeVisible();
    await builder.setDuration(
      'Earliest after the previous stage',
      'Earliest unit',
      '20',
      'seconds',
    );
    await builder.keepContext('Redis', '30', 'minutes');
    await builder.addGroup('indexParams', 'payment', ['context.paymentId']);

    await builder.select('Verify payment');
    await builder.settings.getByRole('radio', { name: /^By lookup/ }).check();
    await builder.addGroup('lookupParams', 'payment', ['request.body.paymentId']);
    await builder.settings.getByLabel('The status is 2xx').check();
    await builder.keepContext('Browser cookie', '5', 'minutes');

    // Only a stage between two others can repeat, so this comes after the others.
    await builder.select('Initiate payment');
    await builder.settings.getByRole('switch', { name: 'Can repeat' }).click();
    await expect(builder.canvas.getByText('1 to 3 times')).toBeVisible();
    await expect(builder.canvas.getByText('after 20 s, within 15 min')).toBeVisible();
    await builder.expectNoProblems();
  });

  await test.step('save a draft, finalize and publish it', async () => {
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible();
    await page.getByRole('button', { name: 'Finalize' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click();
    await expect(page.getByRole('heading', { name: /Version 1/ })).toBeVisible();
    await page.getByRole('link', { name: 'Publish version 1' }).click();
    await publish(1);
  });

  await test.step('change a time limit and publish that too', async () => {
    await page.getByRole('button', { name: 'New version' }).click();
    await builder.select('Process payment');
    await builder.setDuration(
      'Earliest after the previous stage',
      'Earliest unit',
      '45',
      'seconds',
    );
    await expect(builder.canvas.getByText('after 45 s, within 15 min')).toBeVisible();
    await builder.expectNoProblems();
    await page.getByRole('button', { name: 'Finalize' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click();
    await expect(page.getByRole('heading', { name: /Version 2/ })).toBeVisible();
    await page.getByRole('link', { name: 'Publish version 2' }).click();
    await expect(page.getByText('45 s').first()).toBeVisible();
    await publish(2);
  });

  await test.step('go back to the first version', async () => {
    await page.getByRole('button', { name: 'Actions for version 1' }).click();
    await page.getByRole('menuitem', { name: 'Go back to version 1' }).click();
    await page.getByRole('button', { name: 'Go back to version 1' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Go back to version 1' }).click();
    await expect(page.getByText('Version 1 is live')).toBeVisible();
    await page.getByRole('tab', { name: 'Publish history' }).click();
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(4);
  });

  async function publish(version: number): Promise<void> {
    const label = `Publish version ${version}`;
    await page.getByRole('button', { name: label }).click();
    await page.getByRole('dialog').getByRole('button', { name: label }).click();
    await expect(page.getByText(`Version ${version} is live`)).toBeVisible();
  }
});
