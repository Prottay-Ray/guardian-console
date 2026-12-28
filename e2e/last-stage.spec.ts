import { expect, test } from '@playwright/test';
import { KEYS } from '../src/test/booking-flow';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';

test('a last stage checks its path, counts exactly once, and shares its request', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('last'));
  const graph = flowFor(service.id);
  const [create, pay] = graph.stages;
  if (!create || !pay) {
    throw new Error('The example has no stages');
  }
  const last = { ...pay, storagePolicy: null, ttlMs: null };
  const { session } = await api.createDraft(unique('Last stage'), {
    ...graph,
    stages: [
      create,
      { ...last, identifier: pay.identifier && { ...pay.identifier, indexParams: null } },
    ],
    connectors: [{ fromStageKey: KEYS.create, toStageKey: KEYS.initiate }],
  });
  const builder = new Builder(page);
  const { settings } = builder;
  await page.goto(`/editor/${session.id}`);

  await settings.getByRole('switch', { name: 'Share requests with other flows' }).click();
  await builder.select('Initiate payment');
  await builder.field('Path').fill('/bookings/{}/payment');
  await expect(settings.getByText(/^Nothing checks that \/bookings\/\{\} belongs/)).toBeVisible();
  // With the keyboard, the offered row is ready to be finished.
  await settings.getByRole('button', { name: 'Check /bookings/{}' }).press('Enter');
  await expect(settings.locator(':focus')).toHaveAccessibleName(/^Condition 1/);
  await builder.field('Condition 1, second value').fill('context.bookingId');
  await expect(settings.getByText(/compared as a text$/)).toBeVisible();
  await settings.getByRole('switch', { name: 'Count exactly once' }).press('Space');
  await expect(settings.getByText(/remember that it happened/)).toBeVisible();
  await builder.expectNoProblems();

  await page.getByRole('button', { name: 'Finalize' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click();
  await expect(page.getByRole('heading', { name: /Version 1/ })).toBeVisible();
  await expect(page.getByText('Shared with other flows')).toBeVisible();
  // The log of a service can have it, so it is there to be copied.
  await expect(page.getByRole('textbox', { name: 'ID of this version' })).toHaveValue(
    /^[0-9a-f-]{36}$/,
  );
});
