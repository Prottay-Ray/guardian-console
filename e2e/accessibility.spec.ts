import { expect, test, type Page } from '@playwright/test';
import { bookingFlow } from '../src/test/booking-flow';
import type { EditorSession, FlowVersion, Service } from '../src/api/types';
import { expectAccessible } from './support/accessible';
import { expectLoaded } from './support/loaded';
import { TestApi, unique } from './support/api';
import { Builder } from './support/builder';

const SIGNED_OUT = { cookies: [], origins: [] };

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
  const { id: environmentId } = await api.environment('Development');
  await api.send('POST', `/services/${service.id}/credentials`, { environmentId });
  const graph = bookingFlow();
  const stages = graph.stages.map((stage) => ({ ...stage, serviceId: service.id }));
  const live = await api.createFinalized(unique('Accessible'), { ...graph, stages });
  await api.publish(live, 'Development');
  await api.publish(live, 'Development', { audienceIds: ['team-a'] });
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
    // On a slow computer a page could still fade in while its colors are measured.
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } });

    test('pages meet WCAG 2.2 AA', async ({ page }) => {
      // Checks more than twenty pages.
      test.slow();
      const { service, flowId, live, draft } = await prepare(page);
      const projectId = await new TestApi(page).mainProject();
      const pages: [path: string, heading: string | RegExp][] = [
        ['/flows', 'Flows'],
        [`/flows/${flowId}`, /^Accessible/],
        [`/flows/${flowId}?tab=versions`, /^Accessible/],
        [`/flows/${flowId}?tab=environments`, /^Accessible/],
        [`/flows/${flowId}?tab=history`, /^Accessible/],
        [`/flows/${flowId}?tab=people`, /^Accessible/],
        [`/flows/${flowId}?tab=settings`, /^Accessible/],
        [`/flows/${flowId}/versions/${live.id}`, /Version 1/],
        [`/flows/${flowId}/compare?from=${live.id}&to=${draft.id}`, 'Compare versions'],
        ['/projects', 'Projects'],
        [`/projects/${projectId}`, 'Main'],
        [`/projects/${projectId}?tab=services`, 'Main'],
        [`/projects/${projectId}?tab=people`, 'Main'],
        [`/projects/${projectId}?tab=settings`, 'Main'],
        ['/services', 'Services'],
        [`/services/${service.id}`, service.name],
        [`/services/${service.id}?tab=flows`, service.name],
        [`/services/${service.id}?tab=settings`, service.name],
        ['/environments', 'Environments'],
        ['/master-keys', 'Master keys'],
        ['/users', 'Users'],
        ['/audit', 'Audit log'],
        ['/agent-tokens', 'Agent tokens'],
        ['/agent-tokens?view=all', 'Agent tokens'],
        ['/account', /account/i],
      ];
      for (const [path, heading] of pages) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        await expectLoaded(page);
        await expectAccessible(page, path);
      }
    });

    test('publishing meets WCAG 2.2 AA', async ({ page }) => {
      const { flowId } = await prepare(page);
      await page.goto(`/flows/${flowId}?tab=environments`);
      await page.getByRole('button', { name: 'Publish to Development' }).click();
      const dialog = page.getByRole('dialog', { name: 'Publish a version' });
      await dialog.getByRole('radio', { name: /Only some audiences/ }).check();
      await dialog.getByRole('combobox', { name: /Audiences/ }).fill('team-b,not possible,');
      await expect(dialog.getByText(/is not possible/)).toBeVisible();
      await expectAccessible(page, 'publish dialog');
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await page.getByRole('button', { name: 'Publish to Production' }).click();
      await dialog.getByRole('radio', { name: /Enforce/ }).check();
      await expectAccessible(page, 'publish dialog for Production');
      await dialog.getByRole('button', { name: 'Review changes' }).click();
      await expect(page.getByRole('dialog', { name: 'Publish to Production?' })).toBeVisible();
      await expectAccessible(page, 'review for Production');
    });

    test('connecting a coding agent meets WCAG 2.2 AA', async ({ page }) => {
      await page.goto('/agent-tokens');
      await page.getByRole('button', { name: 'Create token' }).click();
      const dialog = page.getByRole('dialog');
      const create = dialog.getByRole('button', { name: 'Create token' });
      const main = dialog.getByRole('checkbox', { name: 'Main', exact: true });
      // On an empty server it is the only project, and therefore chosen already.
      await main.check();
      await main.uncheck();
      await expect(create).toHaveAttribute('aria-disabled', 'true');
      await expectAccessible(page, 'new agent token without a choice');
      await main.check();
      await create.click();
      await expect(dialog.getByText('Enter a name')).toBeVisible();
      await expectAccessible(page, 'new agent token');
      const name = unique('Accessible');
      await dialog.getByLabel('Name', { exact: true }).fill(name);
      await dialog.getByRole('radio', { name: /^All my flows/ }).check();
      await dialog.getByRole('button', { name: 'Create token' }).click();
      for (const agent of ['Claude Code', 'Codex', 'Cursor', 'Another agent']) {
        await dialog.getByRole('tab', { name: agent }).click();
        await expectAccessible(page, `connect ${agent}`);
      }
      await dialog.getByRole('checkbox').check();
      await dialog.getByRole('button', { name: 'Done' }).click();
      await page.getByRole('button', { name: `Revoke ${name}` }).click();
      await expectAccessible(page, 'question before revoking');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
      await page.getByRole('button', { name: /no longer works?$/ }).click();
      await expect(page.getByRole('table', { name: 'Tokens that no longer work' })).toBeVisible();
      await expectAccessible(page, 'tokens that no longer work');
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
      // The condition that was added above is not finished.
      await page.getByRole('button', { name: '2 problems', exact: true }).click();
      await expectAccessible(page, 'expression and problems');
      await builder.settings.getByRole('radio', { name: 'Only these' }).click();
      const fields = builder.settings.getByRole('textbox', { name: 'Context to keep' });
      await fields.fill('bookingId,userId,');
      await expect(builder.settings.getByRole('button', { name: 'Remove userId' })).toBeVisible();
      await expectAccessible(page, 'context to keep');
      await page.getByRole('radio', { name: 'Outline' }).click();
      await expectAccessible(page, 'outline');
      await page.keyboard.press('ControlOrMeta+k');
      await expect(page.getByRole('dialog', { name: 'Commands' })).toBeVisible();
      await expectAccessible(page, 'command menu');
    });

    test('trying a flow out meets WCAG 2.2 AA', async ({ page }) => {
      const { sessionId } = await prepare(page);
      await page.goto(`/editor/${sessionId}`);
      await page.getByRole('button', { name: 'Try it out' }).click();
      const panel = page.getByRole('region', { name: 'Try it out' });
      await panel.getByRole('button', { name: 'Try the whole flow' }).click();
      await expect(panel.getByRole('heading', { name: 'Create booking is done' })).toBeVisible();
      // The canvas shows the whole flow now, with small buttons. The outline has them in full size.
      for (let step = 0; step < 4; step += 1) {
        await page.getByRole('button', { name: 'Zoom In' }).click();
      }
      for (const tab of ['Request', 'Response', 'Stored in the context', 'Run after it']) {
        await panel.getByRole('tab', { name: tab }).click();
        await expectAccessible(page, `try out, ${tab}`);
      }
      await panel.getByRole('button', { name: 'Add a request' }).click();
      await expect(panel.getByRole('heading', { name: 'No stage matches' })).toBeVisible();
      await expectAccessible(page, 'try out, no stage');
      await panel.getByRole('button', { name: 'Paste curl' }).click();
      await page.getByRole('button', { name: 'Add requests' }).click();
      await expectAccessible(page, 'paste curl');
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
      for (const path of ['/sign-in', '/forgot-password', '/set-password']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectAccessible(page, path);
      }
      await context.close();
    });

    test('public pages of a server with email meet WCAG 2.2 AA', async ({ browser }) => {
      const context = await browser.newContext({ storageState: SIGNED_OUT, colorScheme });
      const page = await context.newPage();
      await page.route('**/api/v1/auth/options', (route) =>
        route.fulfill({ json: { emailEnabled: true } }),
      );
      await page.route('**/api/v1/auth/forgot-password', (route) => route.fulfill({ status: 202 }));
      await page.route('**/api/v1/auth/set-password/check', (route) =>
        route.fulfill({ json: { usable: true, codeRequired: true } }),
      );
      await page.goto('/sign-in');
      await page.getByRole('link', { name: 'Forgot password?' }).waitFor();
      await expectAccessible(page, 'sign in');
      await page.getByRole('link', { name: 'Forgot password?' }).click();
      await page.getByLabel('Email').fill('someone@example.test');
      await expectAccessible(page, 'forgotten password');
      await page.getByRole('button', { name: 'Send link' }).click();
      await page.getByRole('button', { name: 'Send again' }).waitFor();
      await expectAccessible(page, 'link sent');
      await page.goto('/set-password#user=1&token=none');
      await page.getByLabel('One-time code').waitFor();
      await page.getByRole('button', { name: 'Set password' }).click();
      await expectAccessible(page, 'one-time code');
      await context.close();
    });
  });
}
