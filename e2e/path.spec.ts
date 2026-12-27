import { expect, test } from '@playwright/test';
import { KEYS } from '../src/test/booking-flow';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';

const LITERALS = [
  ['a path', 'request.path == "/payments/:id/verify"', '/payments/{}/verify'],
  // The console wrote this before it knew what :id means, when the path also had {}.
  ['a pattern', 'request.path.matches("^/payments/:id/verify/[^/]+$")', '/payments/{}/verify/{}'],
] as const;

test('a path with a placeholder of another tool fits every value, and says so', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('path'));
  const { session } = await api.createDraft(unique('Path'), flowFor(service.id));
  await page.goto(`/editor/${session.id}`);
  const builder = new Builder(page);
  const path = builder.field('Path');

  await builder.select('Verify payment');
  await path.fill('/payments/:id/verify');
  await expect(path).toHaveAccessibleDescription(
    'Any value fits at :id, such as /payments/123/verify',
  );
  await builder.expectNoProblems();
  await path.fill('/payments/**');
  await expect(path).toHaveAccessibleDescription(/several/);
  await expect(page.getByRole('button', { name: /^\d problems?$/ })).toBeVisible();
  await path.fill('/payments/<id>/verify');
  await builder.expectNoProblems();
});

for (const [what, clause, repaired] of LITERALS) {
  test(`${what} with a literal placeholder is a problem until someone decides`, async ({
    page,
  }) => {
    const api = new TestApi(page);
    const service = await api.createService(unique('path'));
    const graph = flowFor(service.id);
    const stages = graph.stages.map((stage) =>
      stage.stageKey === KEYS.verify && stage.identifier
        ? {
            ...stage,
            identifier: {
              ...stage.identifier,
              requestMatcher: `request.method == "POST" && ${clause}`,
            },
          }
        : stage,
    );
    const { session } = await api.createDraft(unique('Path'), { ...graph, stages });
    await page.goto(`/editor/${session.id}`);
    const builder = new Builder(page);
    await expect(page.getByRole('button', { name: '1 problem', exact: true })).toBeVisible();
    await builder.select('Verify payment');
    // To look at it changes nothing.
    await expect(builder.field('Path')).toHaveValue(/^\/payments\/:id\/verify/);
    await expect(builder.settings).toContainText('Only a request with exactly “:id”');
    await expect(page.getByRole('button', { name: '1 problem', exact: true })).toBeVisible();
    await builder.settings
      .getByRole('button', { name: 'Let any value fit' })
      .first()
      .press('Enter');
    await builder.expectNoProblems();
    await expect(builder.field('Path')).toHaveAccessibleDescription(/^Any value fits at :id/);
    await expect(builder.stage('Verify payment')).toContainText(repaired);
  });
}

const ONLY_DIGITS = `request.method == "POST" && request.path.matches('^/rentals/[0-9]+/deposit$')`;

test('a path that only fits digits is a warning, and the version can still go live', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('digits'));
  const flowName = unique('Digits');
  const { session, version } = await api.createDraft(flowName, flowFor(service.id));
  await page.goto(`/editor/${session.id}`);
  const builder = new Builder(page);
  const request = builder.settings.locator('[data-field="identifier.requestMatcher"]');

  await test.step('the warning stands at the request and in the list', async () => {
    await builder.select('Verify payment');
    await request.getByRole('radio', { name: 'Expression' }).click();
    await request.getByRole('textbox').fill(ONLY_DIGITS);
    const warning = /"\[0-9\]\+" in the path only fits digits.*Use \[\^\/\]\+ instead/;
    await expect(request.getByText(warning)).toBeVisible();
    await builder.select('Create booking');
    await page.getByRole('button', { name: '1 warning', exact: true }).click();
    const problems = page.getByRole('region', { name: 'Problems' });
    await problems.getByRole('button', { name: warning }).click();
    await expect(builder.field('Name')).toHaveValue('Verify payment');
    await expect(request.getByText(warning)).toBeInViewport();
  });

  await test.step('finalize it, and publish it without checks', async () => {
    await page.getByRole('button', { name: 'Finalize' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Finalize' }).click();
    await page.getByRole('button', { name: 'Publish version 1' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: /^No checks/ }).check();
    await dialog.getByRole('button', { name: 'Publish to Development' }).click();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await page.goto(`/flows/${version.flowId}`);
    await expect(page.getByText('No checks').first()).toBeVisible();
  });
});
