import { expect, test } from '@playwright/test';
import { bookingFlow } from '../src/test/booking-flow';
import { TestApi, unique } from './support/api';
import { Builder } from './support/builder';

async function openFlow(api: TestApi, name: string) {
  const service = await api.createService(unique('service'));
  const graph = bookingFlow();
  const stages = graph.stages.map((stage) => ({ ...stage, serviceId: service.id }));
  const { session } = await api.createDraft(unique(name), { ...graph, stages });
  return { service, session };
}

test('builds with the mouse and undoes only what the message says', async ({ page }) => {
  const { service, session } = await openFlow(new TestApi(page), 'Mouse');
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await page.getByRole('button', { name: 'Fit View' }).click();

  const palette = page.getByRole('complementary', { name: 'Services' });
  await palette
    .getByRole('button', { name: service.name })
    .dragTo(builder.canvas, { targetPosition: { x: 160, y: 90 } });
  const added = builder.stage('New stage');
  await expect(added).toBeVisible();
  await expect(builder.field('Name')).toBeFocused();

  const from = await added.locator('.react-flow__handle-bottom').boundingBox();
  const to = await builder
    .stage('Complete booking')
    .locator('.react-flow__handle-top')
    .boundingBox();
  if (!from || !to) {
    throw new Error('The handles are not visible');
  }
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByLabel('From New stage to Complete booking')).toBeAttached();

  // The description of a connector follows the names of its stages.
  await added.click();
  await builder.field('Name').fill('Refund');
  await expect(page.getByLabel('From Refund to Complete booking')).toBeAttached();

  await page.getByRole('button', { name: 'Delete stage' }).click();
  await expect(builder.stage('Refund')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect(builder.stage('Refund')).toBeVisible();
  const message = page.getByText('1 stage deleted');
  await expect(message).toHaveCount(0);

  await builder.stage('Refund').click();
  await page.getByRole('button', { name: 'Delete stage' }).click();
  await expect(message).toBeVisible();
  await builder.stage('Create booking').click();
  await builder.field('Name').fill('Reserve');
  await expect(message).toHaveCount(0);
});

test('an expression stays open while it is typed', async ({ page }) => {
  const { session } = await openFlow(new TestApi(page), 'Typing');
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await builder.select('Create booking');
  const check = builder.settings.locator('[data-field="validator.requestValidator"]');
  await check.getByRole('radio', { name: 'Expression' }).click();
  const text = check.getByRole('textbox');
  await text.fill('size(request.body.a) > 1');
  await expect(check.getByText(/form cannot show this/)).toBeVisible();
  await text.fill('request.body.a == ');
  await text.press('End');
  await page.keyboard.type('10');
  await expect(text).toBeFocused();
  await expect(text).toHaveText('request.body.a == 10');
  await check.getByRole('radio', { name: 'Form' }).click();
  await expect(check.getByLabel('Condition 1, second value')).toHaveValue('10');
});

test('choosing a next stage works with the keyboard', async ({ page }) => {
  const { session } = await openFlow(new TestApi(page), 'Next');
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await builder.select('Create booking');
  await builder.settings.getByRole('button', { name: 'Add another next stage' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Process payment' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Verify payment' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Complete booking' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel(/^From Create booking to/)).toHaveCount(2);
  await expect(
    builder.settings.getByRole('button', { name: 'Disconnect from Complete booking' }),
  ).toBeVisible();
});

test('taking the other copy in a narrow window never overwrites it', async ({ page }) => {
  const api = new TestApi(page);
  const { session } = await openFlow(api, 'Narrow');
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await builder.select('Create booking');
  const current = await api.send<typeof session>('GET', `/editor-sessions/${session.id}`);
  const [first, ...rest] = current.graph.stages;
  await api.send('PUT', `/editor-sessions/${session.id}/graph`, {
    editRevision: current.editRevision,
    graph: { ...current.graph, stages: [{ ...first, name: 'From the other tab' }, ...rest] },
  });
  await builder.field('Name').fill('Mine');
  await page.setViewportSize({ width: 900, height: 700 });
  await page.getByRole('button', { name: 'Load the other copy' }).click();
  await expect(builder.stage('From the other tab')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.reload();
  await expect(builder.stage('From the other tab')).toBeVisible();
});
