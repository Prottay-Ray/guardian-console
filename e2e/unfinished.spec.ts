import { expect, test, type Page } from '@playwright/test';
import { bookingFlow } from '../src/test/booking-flow';
import { TestApi, unique } from './support/api';
import { Builder } from './support/builder';

/*
 * Whoever builds a flow trusts "No problems". So whatever is half entered has to be a problem, and has
 * to stay until somebody finishes or removes it. Each test looks at what the real server says.
 */

async function openFlow(page: Page) {
  const api = new TestApi(page);
  const service = await api.createService(unique('service'));
  const graph = bookingFlow();
  const stages = graph.stages.map((stage) => ({ ...stage, serviceId: service.id }));
  const { session } = await api.createDraft(unique('Half'), { ...graph, stages });
  await page.goto(`/editor/${session.id}`);
  const builder = new Builder(page);
  await builder.expectNoProblems();
  return { builder, api, sessionId: session.id };
}

const problems = (page: Page, count = 1) =>
  page.getByRole('button', { name: count === 1 ? '1 problem' : `${count} problems`, exact: true });

/** The settings of one field, such as "validator.requestValidator". */
const block = (builder: Builder, field: string) =>
  builder.settings.locator(`[data-field="${field}"]`);

test(
  'a condition that is half entered is a problem until it is finished',
  { tag: '@every-browser' },
  async ({ page }) => {
    const { builder } = await openFlow(page);
    await builder.select('Verify payment');
    const check = block(builder, 'validator.requestValidator');
    await check.getByRole('button', { name: 'Add a condition' }).click();
    const left = check.getByLabel('Condition 1, first value');
    const right = check.getByLabel('Condition 1, second value');
    await expect(left).toBeFocused();
    await left.fill('request.body.amount');
    await expect(problems(page)).toBeVisible();

    // Another stage, and back.
    await builder.select('Create booking');
    await expect(problems(page)).toBeVisible();
    await builder.select('Verify payment');
    await expect(left).toHaveValue('request.body.amount');
    await expect(right).toHaveValue('');

    // Finalizing leads to it instead of asking.
    await page.getByRole('button', { name: 'Finalize' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const drawer = page.getByRole('region', { name: 'Problems' });
    await expect(drawer).toContainText('Condition 1 of the request check is not finished');
    await builder.select('Create booking');
    await drawer.getByRole('button', { name: /Condition 1 of the request check/ }).click();
    await expect(right).toBeFocused();

    // A draft and a reload keep it.
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByText(/Saved as draft version/)).toBeVisible();
    await page.reload();
    await expect(problems(page)).toBeVisible();
    await builder.select('Verify payment');
    await expect(left).toHaveValue('request.body.amount');

    await right.fill('context.amount');
    await builder.expectNoProblems();
  },
);

test('a check that is cleared does not stay in use, also after undo and redo', async ({ page }) => {
  const { builder, api, sessionId } = await openFlow(page);
  await builder.select('Verify payment');
  const check = block(builder, 'validator.requestValidator');
  await check.getByRole('button', { name: 'Add a condition' }).click();
  await check.getByLabel('Condition 1, first value').fill('request.body.amount');
  const right = check.getByLabel('Condition 1, second value');
  await right.fill('context.pri');
  await builder.expectNoProblems();
  // Longer than edits of one field are undone together.
  await page.waitForTimeout(1600);
  await right.fill('');
  await expect(problems(page)).toBeVisible();
  await expect(check).not.toContainText('context.pri');

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(right).toHaveValue('context.pri');
  await builder.expectNoProblems();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(right).toHaveValue('');
  await expect(problems(page)).toBeVisible();

  // Nor can anybody else finalize it, such as a coding agent.
  const { editRevision } = await api.send<{ editRevision: number }>(
    'GET',
    `/editor-sessions/${sessionId}`,
  );
  await expect(
    api.send('POST', `/editor-sessions/${sessionId}/finalize`, { editRevision }),
  ).rejects.toThrow(/FLOW_INVALID/);
});

const OTHER_FORMS: {
  what: string;
  stage: string;
  begin: (builder: Builder) => Promise<void>;
  text: RegExp;
}[] = [
  {
    what: 'a condition of the response',
    stage: 'Verify payment',
    begin: async (builder) => {
      const response = block(builder, 'validator.responseValidator');
      await response.getByRole('button', { name: 'Add a condition' }).click();
      await response.getByLabel('Condition 1, first value').fill('OK');
    },
    text: /Condition 1 of the response check is not finished/,
  },
  {
    what: 'a condition of the request',
    stage: 'Verify payment',
    begin: async (builder) => {
      const request = block(builder, 'identifier.requestMatcher');
      await request.getByRole('button', { name: 'Add a condition' }).click();
      await request.getByLabel('Condition 1, name').fill('type');
    },
    text: /Condition 1 of the request is not finished/,
  },
  {
    what: 'a path without a slash',
    stage: 'Verify payment',
    begin: (builder) => builder.field('Path').fill('verify'),
    text: /The path starts with a slash/,
  },
  {
    what: 'an empty list of what to keep',
    stage: 'Verify payment',
    begin: (builder) => builder.settings.getByRole('radio', { name: 'Only these' }).click(),
    text: /Enter which fields of the context to keep/,
  },
  {
    what: 'a group of a lookup',
    stage: 'Process payment',
    begin: async (builder) => {
      const lookup = block(builder, 'identifier.lookupParams');
      await lookup.getByRole('button', { name: 'Add a group' }).click();
      await lookup.getByLabel('Group 2, name').fill('other');
    },
    text: /Group 2 of the lookup is not finished/,
  },
  {
    what: 'a group to find the run by',
    stage: 'Process payment',
    begin: async (builder) => {
      const index = block(builder, 'identifier.indexParams');
      await index.getByLabel('Group 1, value 1').fill('paymentId');
    },
    text: /Group 1 to find the run by is not finished/,
  },
];

for (const { what, stage, begin, text } of OTHER_FORMS) {
  test(`${what} is a problem, and stays after leaving the stage`, async ({ page }) => {
    const { builder } = await openFlow(page);
    await builder.select(stage);
    await begin(builder);
    await builder.select('Create booking');
    const button = page.getByRole('button', { name: /^\d problems?$/ });
    await button.click();
    const drawer = page.getByRole('region', { name: 'Problems' });
    await expect(drawer).toContainText(text);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await builder.expectNoProblems();
  });
}

test('a time that is not a number does not become "no limit"', async ({ page }) => {
  const { builder } = await openFlow(page);
  await builder.select('Verify payment');
  const latest = builder.field('Latest after the previous stage');
  await latest.fill('5');
  await latest.press('End');
  await page.keyboard.type('-');
  await expect(latest).toHaveValue('5');
  await builder.select('Create booking');
  await builder.select('Verify payment');
  await expect(latest).toHaveValue('5');
});
