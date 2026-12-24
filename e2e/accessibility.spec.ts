import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { bookingFlow } from '../src/test/booking-flow';
import type { EditorSession, FlowVersion, Service } from '../src/api/types';
import { TestApi, unique } from './support/api';
import { Builder } from './support/builder';

const SIGNED_OUT = { cookies: [], origins: [] };
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectAccessible(page: Page, screen: string, part = 'html'): Promise<void> {
  // Colors halfway through a transition say nothing about the design.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      // Something that is loading never stops moving.
      .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
      .every((animation) => animation.playState !== 'running'),
  );
  const { violations } = await new AxeBuilder({ page }).include(part).withTags(TAGS).analyze();
  const found = violations.map(({ id, nodes }) => ({
    id,
    elements: nodes
      .slice(0, 3)
      .map((node) => `${String(node.target)} ${node.failureSummary ?? ''}`),
  }));
  expect.soft(found, screen).toEqual([]);
}

interface Data {
  service: Service;
  flowId: number;
  live: FlowVersion;
  draft: FlowVersion;
  sessionId: string;
}

/** A live version, and a draft that differs from it and has a problem. */
async function prepare(page: Page): Promise<Data> {
  const api = new TestApi(page);
  const service = await api.createService(unique('service'));
  await api.send('POST', `/services/${service.id}/credentials`);
  const graph = bookingFlow();
  const stages = graph.stages.map((stage) => ({ ...stage, serviceId: service.id }));
  const first = await api.createDraft(unique('Accessible'), { ...graph, stages });
  const live = await api.send<FlowVersion>(
    'POST',
    `/editor-sessions/${first.session.id}/finalize`,
    { editRevision: 1 },
  );
  await api.send('POST', `/flows/${live.flowId}/versions/${live.id}/publish`);
  const session = await api.send<EditorSession>('POST', '/editor-sessions', {
    flowId: live.flowId,
  });
  const changed = stages.map((stage, index) => (index === 1 ? { ...stage, ttlMs: null } : stage));
  await api.send('PUT', `/editor-sessions/${session.id}/graph`, {
    editRevision: session.editRevision,
    graph: { ...graph, stages: changed },
  });
  const draft = await api.send<FlowVersion>('POST', `/editor-sessions/${session.id}/save`, {
    editRevision: session.editRevision + 1,
  });
  return { service, flowId: live.flowId, live, draft, sessionId: session.id };
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test('pages meet WCAG 2.2 AA', async ({ page }) => {
      const { service, flowId, live, draft } = await prepare(page);
      const pages: [path: string, heading: string | RegExp][] = [
        ['/flows', 'Flows'],
        [`/flows/${flowId}`, /^Accessible/],
        [`/flows/${flowId}?tab=history`, /^Accessible/],
        [`/flows/${flowId}?tab=settings`, /^Accessible/],
        [`/flows/${flowId}/versions/${live.id}`, /Version 1/],
        [`/flows/${flowId}/compare?from=${live.id}&to=${draft.id}`, 'Compare versions'],
        ['/services', 'Services'],
        [`/services/${service.id}`, service.name],
        ['/users', 'Users'],
        ['/account', /account/i],
      ];
      for (const [path, heading] of pages) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
        await expectAccessible(page, path);
      }
    });

    test('the flow builder meets WCAG 2.2 AA', async ({ page }) => {
      const { sessionId } = await prepare(page);
      const builder = new Builder(page);
      await page.goto(`/editor/${sessionId}`);
      const problems = page.getByRole('button', { name: '1 problem', exact: true });
      await expect(problems).toBeVisible();
      await expectAccessible(page, 'canvas and flow settings');
      await builder.select('Process payment');
      const request = builder.settings.locator('[data-field="identifier.requestMatcher"]');
      await request.getByRole('button', { name: 'Add a condition' }).click();
      await expect(request.getByRole('group', { name: 'Condition 1' })).toBeVisible();
      await expectAccessible(page, 'stage settings');
      await builder.canvas.getByRole('button', { name: 'Rename Process payment' }).click();
      await expect(builder.canvas.getByRole('textbox', { name: 'Stage name' })).toBeFocused();
      await expectAccessible(page, 'a name on the canvas');
      await page.keyboard.press('Escape');
      await builder.settings.getByRole('radio', { name: 'Expression' }).first().click();
      await expect(builder.settings.getByRole('textbox', { name: /expression/ })).toBeVisible();
      await problems.click();
      await expectAccessible(page, 'expression and problems');
      await builder.settings.getByRole('radio', { name: 'Only these' }).click();
      const fields = builder.settings.getByRole('textbox', { name: 'Fields to carry' });
      await fields.fill('bookingId,userId,');
      await expect(builder.settings.getByRole('button', { name: 'Remove userId' })).toBeVisible();
      await expectAccessible(page, 'fields to carry');
      await page.getByRole('radio', { name: 'Outline' }).click();
      await expectAccessible(page, 'outline');
      await page.keyboard.press('ControlOrMeta+k');
      await expect(page.getByRole('dialog', { name: 'Commands' })).toBeVisible();
      await expectAccessible(page, 'command menu');
    });

    test('open lists meet WCAG 2.2 AA', async ({ page }) => {
      const { sessionId } = await prepare(page);
      // The search only appears when there are more services than fit at a glance.
      const api = new TestApi(page);
      await Promise.all(Array.from({ length: 8 }, () => api.createService(unique('service'))));
      const builder = new Builder(page);
      const list = page.getByRole('listbox');
      await page.goto(`/editor/${sessionId}`);
      await builder.select('Process payment');

      await builder.field('Service').click();
      await expect(page.getByRole('combobox', { name: 'Search' })).toBeFocused();
      await expectAccessible(page, 'list with a search');
      await page.keyboard.press('Escape');
      await expect(list).toHaveCount(0);

      await builder.field('Method').click();
      await expect(list).toBeVisible();
      // Radix hides the page from screen readers meanwhile and keeps the focus in the list. Axe only
      // sees the first half of that, so it looks at the list alone.
      await expectAccessible(page, 'list', '[role=listbox]');
      await page.keyboard.press('Escape');
      await expect(list).toHaveCount(0);

      const check = builder.settings.locator('[data-field="validator.requestValidator"]');
      await check.getByRole('button', { name: 'Add a condition' }).click();
      await check.getByLabel('Condition 1, first value').click();
      await page.keyboard.press('ArrowDown');
      await expect(list).toBeVisible();
      await expectAccessible(page, 'suggestions');
      await page.keyboard.press('Escape');

      const menu = page.getByRole('menu');
      await page.getByRole('button', { name: 'Add stage', exact: true }).click();
      await expect(menu).toBeVisible();
      await expectAccessible(page, 'services on the canvas', '[role=menu]');
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      await page.getByRole('button', { name: /Administrator/ }).click();
      await expect(menu).toBeVisible();
      await expectAccessible(page, 'account menu', '[role=menu]');
    });

    test('the gallery meets WCAG 2.2 AA', async ({ browser }) => {
      const context = await browser.newContext({ storageState: SIGNED_OUT, colorScheme });
      const page = await context.newPage();
      await page.goto('/gallery.html');
      await page.waitForLoadState('networkidle');
      const title = page.getByRole('heading', { level: 1, name: 'Shared parts' });
      test.skip(!(await title.isVisible()), 'Only the development server has the gallery');
      await expectAccessible(page, 'gallery');
      await context.close();
    });

    test('public pages meet WCAG 2.2 AA', async ({ browser }) => {
      const context = await browser.newContext({ storageState: SIGNED_OUT, colorScheme });
      const page = await context.newPage();
      for (const path of ['/sign-in', '/set-password']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectAccessible(page, path);
      }
      await context.close();
    });
  });
}
