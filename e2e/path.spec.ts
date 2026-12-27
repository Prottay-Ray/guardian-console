import { expect, test } from '@playwright/test';
import { KEYS } from '../src/test/booking-flow';
import { flowFor, TestApi, unique } from './support/api';
import { Builder } from './support/builder';

const LITERAL = 'request.method == "POST" && request.path == "/payments/:id/verify"';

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

test('a stage that only fits a literal placeholder is a problem until someone decides', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('path'));
  const graph = flowFor(service.id);
  const stages = graph.stages.map((stage) =>
    stage.stageKey === KEYS.verify && stage.identifier
      ? { ...stage, identifier: { ...stage.identifier, requestMatcher: LITERAL } }
      : stage,
  );
  const { session } = await api.createDraft(unique('Path'), { ...graph, stages });
  await page.goto(`/editor/${session.id}`);
  const builder = new Builder(page);
  await expect(page.getByRole('button', { name: '1 problem', exact: true })).toBeVisible();
  await builder.select('Verify payment');
  // To look at it changes nothing.
  await expect(builder.field('Path')).toHaveValue('/payments/:id/verify');
  await expect(builder.settings).toContainText('Only a request with exactly “:id”');
  await expect(page.getByRole('button', { name: '1 problem', exact: true })).toBeVisible();
  await builder.settings.getByRole('button', { name: 'Let any value fit' }).first().press('Enter');
  await builder.expectNoProblems();
});
