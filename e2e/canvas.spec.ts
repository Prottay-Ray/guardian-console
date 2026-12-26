import { expect, test } from '@playwright/test';
import { bookingFlow } from '../src/test/booking-flow';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';

async function openFlow(api: TestApi, name: string) {
  const service = await api.createService(unique('service'));
  const graph = bookingFlow();
  const stages = graph.stages.map((stage) => ({ ...stage, serviceId: service.id }));
  const { session } = await api.createDraft(unique(name), { ...graph, stages });
  return { service, session };
}

test(
  'builds with the mouse, and undoes a deletion',
  { tag: '@every-browser' },
  async ({ page }) => {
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
    // The message offers the same, but only for four seconds, which is too short to rely on here.
    await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
    await expect(builder.stage('Refund')).toBeVisible();
  },
);

test('the legend hides nothing on the canvas in a small window', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  const { session } = await openFlow(new TestApi(page), 'Legend');
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  const canvas = await builder.canvas.boundingBox();
  const legend = await page.getByText('Run kept client-side').boundingBox();
  expect(legend?.y).toBeGreaterThanOrEqual((canvas?.y ?? 0) + (canvas?.height ?? 0));
});

test('adds, renames and deletes stages on the board itself', async ({ page }) => {
  const api = new TestApi(page);
  // With more than one service, the board has to ask which one a stage belongs to.
  const service = await api.createService(unique('board'));
  await api.createService(unique('board'));
  const builder = new Builder(page);
  // The filter also chooses the project of the new flow.
  await page.goto(`/flows?project=${await api.mainProject()}`);
  await page.getByRole('button', { name: 'New flow' }).first().click();
  await page.getByRole('dialog').getByLabel('Name').fill(unique('Board'));
  await page.getByRole('button', { name: 'Start building' }).click();

  await page.getByRole('button', { name: 'Add the first stage' }).click();
  await page.getByRole('menuitem', { name: service.name }).click();
  const first = builder.stage('New stage').first();
  await expect(first).toBeVisible();
  await expect(builder.field('Name')).toBeFocused();

  // The first click selects a stage, and the next one on its name changes it.
  await first.getByRole('button', { name: 'Rename New stage' }).click();
  const name = builder.canvas.getByRole('textbox', { name: 'Stage name' });
  await expect(name).toBeFocused();
  await name.fill('Nobody wants this');
  await name.press('Escape');
  await expect(builder.stage('New stage')).toBeVisible();
  await builder.canvas.getByRole('button', { name: 'Rename New stage' }).click();
  await name.fill('Reserve');
  await name.press('Enter');
  await expect(builder.stage('Reserve')).toBeVisible();
  await expect(builder.field('Name')).toHaveValue('Reserve');
  await builder.canvas.getByRole('button', { name: 'Rename Reserve' }).click();
  await name.fill('Reserve a seat');
  const board = await builder.canvas.boundingBox();
  if (!board) {
    throw new Error('The board is not visible');
  }
  await page.mouse.click(board.x + 60, board.y + board.height / 2);
  await expect(name).toBeHidden();
  await expect(builder.stage('Reserve a seat')).toBeVisible();

  // A connector that is pulled to an empty place brings its own stage.
  const from = await builder
    .stage('Reserve a seat')
    .locator('.react-flow__handle-bottom')
    .boundingBox();
  if (!from) {
    throw new Error('The handle is not visible');
  }
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 130, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByLabel('From Reserve a seat to New stage')).toBeAttached();

  await page.mouse.dblclick(board.x + 100, board.y + 150);
  await page.getByRole('menuitem', { name: service.name }).click();
  await expect(builder.stage('New stage 2')).toBeVisible();

  await builder.canvas.getByRole('button', { name: 'Delete New stage 2' }).click();
  await expect(builder.stage('New stage 2')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
  await expect(builder.stage('New stage 2')).toBeVisible();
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

test('a stage moves with buttons, without dragging it', async ({ page }) => {
  const api = new TestApi(page);
  const { session } = await openFlow(api, 'Buttons');
  const builder = new Builder(page);
  const place = async () => {
    const { graph } = await api.send<typeof session>('GET', `/editor-sessions/${session.id}`);
    const stage = graph.stages.find((it) => it.name === 'Verify payment');
    return { x: stage?.positionX ?? 0, y: stage?.positionY ?? 0 };
  };
  await page.goto(`/editor/${session.id}`);
  await builder.select('Verify payment');
  const buttons = page.getByRole('group', { name: 'Move the selected stages' });
  const [below, legend] = await Promise.all([
    buttons.boundingBox(),
    page.getByText('Run kept client-side').boundingBox(),
  ]);
  expect((below?.y ?? 0) + (below?.height ?? 0)).toBeLessThan(legend?.y ?? 0);
  await buttons.getByRole('button', { name: 'Move left' }).click();
  // The flow had no places before, so the first change stores those that the editor chose.
  await expect.poll(place).not.toEqual({ x: 0, y: 0 });
  const { x, y } = await place();
  await buttons.getByRole('button', { name: 'Move right' }).click();
  await buttons.getByRole('button', { name: 'Move right' }).click();
  await buttons.getByRole('button', { name: 'Move down' }).click();
  await expect.poll(place).toEqual({ x: x + 80, y: y + 40 });
});

test('shows the problems of one stage from its icon', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('service'));
  const graph = bookingFlow();
  // Two stages have a request that the server cannot read.
  const stages = graph.stages.map((stage, index) => ({
    ...stage,
    serviceId: service.id,
    identifier:
      stage.identifier && (index === 1 || index === 2)
        ? { ...stage.identifier, requestMatcher: `request.metod == "${index}"` }
        : stage.identifier,
  }));
  const { session } = await api.createDraft(unique('Problems'), { ...graph, stages });
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await page.getByRole('button', { name: 'Fit View' }).click();

  const drawer = page.getByRole('region', { name: 'Problems' });
  const rows = drawer.getByRole('listitem');
  await builder.canvas.getByRole('button', { name: 'in Initiate payment' }).click();
  await expect(drawer.getByRole('heading', { name: 'Problems in Initiate payment' })).toBeVisible();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText('Initiate payment');
  await expect(builder.field('Name')).toHaveValue('Initiate payment');

  await drawer.getByRole('button', { name: 'Show all' }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: '2 problems', exact: true }).click();
  await expect(drawer).toHaveCount(0);
});

test('tells requests with the same method and path apart', async ({ page }) => {
  const { session } = await openFlow(new TestApi(page), 'Conditions');
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await builder.select('Process payment');
  await builder.field('Path').fill('/api/v1/payment/{}/details');

  const conditions = [
    { part: 'Query parameter', name: 'type', value: 'card' },
    { part: 'Header', name: 'X-Channel', test: 'is not', value: 'web' },
    { part: 'Cookie', name: 'plan', value: 'gold' },
    { part: 'Cookie', name: 'beta', test: 'is missing' },
    { part: 'Body field', name: 'payment.amount', value: '5' },
    { part: 'Body field', name: 'payment.type', test: 'matches', value: 'card|upi' },
  ];
  const request = builder.settings.locator('[data-field="identifier.requestMatcher"]');
  for (const [index, { part, name, test, value }] of conditions.entries()) {
    await request.getByRole('button', { name: 'Add a condition' }).click();
    const row = request.getByRole('group', { name: `Condition ${index + 1}` });
    const choose = async (label: RegExp, option: string) => {
      await row.getByLabel(label).click();
      await page.getByRole('option', { name: option, exact: true }).click();
    };
    await choose(/part of the request/, part);
    await row.getByLabel(/, name$/).fill(name);
    if (test) {
      await choose(/comparison/, test);
    }
    if (value) {
      await row.getByLabel(/, value$/).fill(value);
    }
  }
  await expect(builder.stage('Process payment')).toContainText('6 conditions');
  // The server compiles the expression, so this also shows that it accepts every condition.
  await expect(page.getByText('Changes kept')).toBeVisible();
  await builder.expectNoProblems();

  await page.reload();
  await builder.select('Process payment');
  await expect(request.getByRole('group')).toHaveCount(conditions.length);
  await expect(builder.field('Path')).toHaveValue('/api/v1/payment/{}/details');
});

test('changes the service of a stage on the board', async ({ page }) => {
  const api = new TestApi(page);
  const { service, session } = await openFlow(api, 'Service');
  const other = await api.createService(unique('other'));
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await page.getByRole('button', { name: 'Fit View' }).click();

  const picker = builder.canvas.getByRole('combobox', { name: 'Service of Process payment' });
  await expect(picker).toHaveText(service.name);
  await picker.click();
  await page.getByRole('option', { name: other.name }).click();
  await expect(picker).toHaveText(other.name);
  await builder.select('Process payment');
  await expect(builder.field('Service')).toHaveText(other.name);

  // In an open list, these keys must not move or delete the stage.
  await picker.press('Enter');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Delete');
  await page.keyboard.press('Escape');
  await expect(picker).toHaveText(other.name);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(picker).toHaveText(service.name);
});

test('the settings keep their width and height, and can be hidden', async ({ page }) => {
  const { session } = await openFlow(new TestApi(page), 'Steady');
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await builder.select('Process payment');
  const { settings } = builder;

  await settings.getByRole('switch', { name: 'Can repeat' }).click();
  await expect(builder.field('At most')).toBeVisible();
  const widths = await builder.field('At most').evaluate((element) => {
    const pane = element.closest('aside')?.firstElementChild;
    return { content: pane?.scrollWidth, pane: pane?.clientWidth };
  });
  expect(widths.content).toBe(widths.pane);

  for (const field of [
    'identifier.requestMatcher',
    'validator.requestValidator',
    'validator.responseValidator',
  ]) {
    const block = settings.locator(`[data-field="${field}"]`);
    const height = async () => (await block.boundingBox())?.height;
    const before = await height();
    await block.getByRole('radio', { name: 'Expression' }).click();
    await expect(block.getByRole('textbox')).toBeVisible();
    expect(await height(), field).toBe(before);
    await block.getByRole('radio', { name: 'Form' }).click();
    expect(await height(), field).toBe(before);
  }

  await settings.getByRole('button', { name: 'Hide settings' }).click();
  await expect(builder.field('Name')).toHaveCount(0);
  await expect(settings.getByRole('button', { name: 'Show settings' })).toBeFocused();
  // Adding a stage leaves them hidden, but what it misses has to be shown where it can be filled in.
  await builder.canvas.getByRole('button', { name: 'Add a stage after Process payment' }).click();
  await expect(builder.stage('New stage')).toBeVisible();
  await expect(builder.field('Name')).toHaveCount(0);
  await page.getByRole('button', { name: /still missing$/ }).click();
  const drawer = page.getByRole('region', { name: 'Problems' });
  const missing = drawer.getByRole('listitem').filter({ hasText: 'New stage' }).first();
  await missing.getByRole('button').first().click();
  await expect(builder.field('Name')).toHaveValue('New stage');
});

test('keeps the flow in the middle when the window changes its width', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('service'));
  const version = await api.createFinalized(unique('Resize'), flowFor(service.id));
  const canvas = page.locator('.react-flow');
  const offCentre = async () => {
    const area = await canvas.boundingBox();
    const stage = await page.locator('.react-flow__node').first().boundingBox();
    return area && stage
      ? Math.abs(area.x + area.width / 2 - stage.x - stage.width / 2)
      : Number.NaN;
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/flows/${version.flowId}/versions/${version.id}`);
  // The zoom buttons take a little space on the right.
  await expect.poll(offCentre).toBeLessThan(40);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(offCentre).toBeLessThan(40);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(offCentre).toBeLessThan(40);
});
