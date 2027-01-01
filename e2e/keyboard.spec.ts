import { expect, test, type Page } from '@playwright/test';
import { TestProgram } from './support/agent-program';
import type { EditorSession } from '../src/api/types';
import { flowFor, TestApi, unique } from './support/api';

/** Safari on a Mac only stops at links and buttons when Option is held, unless a setting changes that. */
function tabKey(page: Page, key: string): string {
  const isSafari = page.context().browser()?.browserType().name() === 'webkit';
  return isSafari && process.platform === 'darwin' ? `Alt+${key}` : key;
}

/** Moves through the page with Tab until the wanted control has the focus. */
async function tabTo(page: Page, name: string | RegExp, key = 'Tab', stops = 60): Promise<void> {
  for (let step = 0; step < stops; step += 1) {
    await page.keyboard.press(tabKey(page, key));
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLInputElement | null;
      const labels = Array.from(element?.labels ?? []).map((label) => label.textContent);
      const names = [element?.getAttribute('aria-label'), labels.join(' '), element?.textContent];
      return names.find(Boolean) ?? '';
    });
    const matches = typeof name === 'string' ? focused.trim() === name : name.test(focused.trim());
    if (matches) {
      return;
    }
  }
  throw new Error(`Could not reach ${String(name)} with the keyboard`);
}

test('builds and finalizes a flow without a mouse', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('orders'));
  // The filter only appears when there are more services than fit at a glance.
  await Promise.all(Array.from({ length: 8 }, () => api.createService(unique('service'))));
  // The filter also chooses the project of the new flow.
  await page.goto(`/flows?project=${await api.mainProject()}`);
  await expect(page.getByRole('heading', { name: 'Flows', exact: true })).toBeVisible();

  await tabTo(page, 'New flow');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByLabel('Name', { exact: true })).toBeFocused();
  await page.keyboard.type(unique('Order'));
  await page.keyboard.press('Enter');

  const name = page
    .getByRole('complementary', { name: 'Settings' })
    .getByLabel('Name', { exact: true });
  await expect(page.getByRole('heading', { name: 'Flow settings' })).toBeVisible();
  await tabTo(page, 'Filter services');
  await page.keyboard.type(service.name);
  await tabTo(page, service.name);
  await page.keyboard.press('Enter');
  await expect(name).toBeFocused();
  await page.keyboard.type('Create order');
  await tabTo(page, 'Path');
  await page.keyboard.type('/orders');
  await tabTo(page, /^Client-side/);
  await page.keyboard.press('Space');
  await tabTo(page, 'Keep it for');
  await page.keyboard.type('10');

  // The command menu adds the next stage after the selected one.
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type(service.name);
  await page.keyboard.press('Enter');
  await expect(name).toBeFocused();
  await page.keyboard.type('Confirm order');
  await tabTo(page, 'Path');
  await page.keyboard.type('/orders/confirm');

  await expect(page.getByRole('button', { name: 'No problems' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('finalize');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await tabTo(page, 'Finalize');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /Version 1/ })).toBeVisible();
});

test('builds a flow in the outline, runs it and switches it off without a mouse', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('outline'));
  await page.goto(`/flows?project=${await api.mainProject()}`);
  // It comes later than the page, once the projects are known.
  await expect(page.getByRole('button', { name: 'New flow' }).first()).toBeVisible();
  await tabTo(page, 'New flow');
  await page.keyboard.press('Enter');
  const flow = unique('Outline');
  await page.keyboard.type(flow);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Flow settings' })).toBeVisible();

  await tabTo(page, 'Canvas');
  // A person holds the key for a moment, and the choice needs that.
  await page.keyboard.press('ArrowRight', { delay: 50 });
  await expect(page.getByRole('radio', { name: 'Outline' })).toBeChecked();
  // The list of services has a stop for each of them, which the first link of the page skips.
  await tabTo(page, 'Skip to the stages', 'Shift+Tab');
  await page.keyboard.press('Enter');
  await tabTo(page, 'Add the first stage');
  await page.keyboard.press('Enter');
  await page.keyboard.type(service.name);
  await page.keyboard.press('Enter');

  const settings = page.getByRole('complementary', { name: 'Settings' });
  const name = settings.getByLabel('Name', { exact: true });
  const stages = ['Create order', 'Pay', 'Confirm payment', 'Complete order'];
  for (const [index, stage] of stages.entries()) {
    await expect(name).toBeFocused();
    await page.keyboard.type(stage);
    await tabTo(page, 'Path');
    await page.keyboard.type(`/orders/${index + 1}`);
    if (index < stages.length - 1) {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: stage, exact: true })).toBeFocused();
      await tabTo(page, `Add a stage after ${stage}`);
      await page.keyboard.press('Enter');
    }
  }
  await expect(page.getByRole('button', { name: 'No problems' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('finalize');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await tabTo(page, 'Finalize');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: /Version 1/ })).toBeVisible();

  await tabTo(page, 'Publish version 1');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await tabTo(page, 'Environment');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: /Development/ })).toBeVisible();
  await page.keyboard.type('Dev');
  await page.keyboard.press('Enter');
  await tabTo(page, 'Publish to Development');
  await page.keyboard.press('Enter');
  await tabTo(page, 'Done');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);

  await tabTo(page, flow, 'Shift+Tab');
  await page.keyboard.press('Enter');
  await tabTo(page, 'Overview');
  for (const tab of ['Versions', 'History', 'People', 'Environments']) {
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: tab, selected: true })).toBeFocused();
  }
  await tabTo(page, 'On for Whole environment');
  await page.keyboard.press('Space');
  const toggle = page.getByRole('switch', { name: 'On for Whole environment' });
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeFocused();
});

test('creates an agent token and revokes it without a mouse', async ({ page }) => {
  await page.goto('/projects');
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  await tabTo(page, /Administrator/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.type('Agent');
  await expect(page.getByRole('menuitem', { name: 'Agent tokens' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Create token' })).toBeVisible();
  await tabTo(page, 'Create token');
  await page.keyboard.press('Enter');
  const name = unique('Keys');
  await expect(page.getByRole('dialog').getByLabel('Name', { exact: true })).toBeFocused();
  await page.keyboard.type(name);
  await tabTo(page, /^Only what I choose/);
  await page.keyboard.press('ArrowDown', { delay: 50 });
  await expect(page.getByRole('radio', { name: /^All my flows/ })).toBeChecked();
  await tabTo(page, 'Create token');
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: `Connect ${name}` });
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeFocused();
  await tabTo(page, 'Claude Code');
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('tab', { name: 'Codex', selected: true })).toBeFocused();
  await tabTo(page, /^I have connected my agent/);
  await page.keyboard.press('Space');
  await tabTo(page, 'Done');
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveCount(0);

  await tabTo(page, `Revoke ${name}`);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await tabTo(page, 'Revoke');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('row', { name })).toHaveCount(0);
});

test('a list gives the focus back at once, also when the browser is slow to open it', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('list'));
  const version = await api.createFinalized(unique('List'), flowFor(service.id));
  // Stands for a slow computer, where the list is closed again before its opening animation began.
  await page.addInitScript(() => {
    const hold = (event: Event) => event.stopImmediatePropagation();
    document.addEventListener('animationstart', hold, true);
    document.addEventListener('animationend', hold, true);
  });
  await page.goto(`/flows/${version.flowId}/versions/${version.id}`);
  await page.getByRole('button', { name: 'Publish version 1' }).click();
  const environment = page.getByRole('combobox', { name: 'Environment' });
  await environment.press('Enter');
  await expect(page.getByRole('option', { name: /Development/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(environment).toBeFocused();
  await tabTo(page, 'Publish to Development');
});

test('adds a person and creates a credential without a mouse', async ({ page }) => {
  await page.goto('/users');
  await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
  await tabTo(page, 'Add user');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Name', { exact: true })).toBeFocused();
  const person = unique('Person');
  await page.keyboard.type(person);
  await tabTo(page, 'Email');
  await page.keyboard.type(`${person.toLowerCase()}@example.test`);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: `${person} was added` })).toBeVisible();
  await tabTo(page, 'Done');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Add user' })).toBeFocused();

  const service = await new TestApi(page).createService(unique('keys'));
  await page.goto(`/services/${service.id}`);
  await expect(page.getByRole('heading', { name: service.name })).toBeVisible();
  await tabTo(page, 'Create credential for Development');
  await page.keyboard.press('Enter');
  await expect(dialog.getByLabel('Secret', { exact: true })).toBeVisible();
  await tabTo(page, 'I have stored the secret');
  await page.keyboard.press('Space');
  await tabTo(page, 'Done');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('list', { name: 'Credentials for Development' })).toBeVisible();
});

test('chooses a single flow for a program without a mouse', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('reach'));
  const name = unique('Reached');
  // Somebody with a single project finds it chosen already.
  await api.send('POST', '/projects', { name: unique('Another') });
  await api.createFinalized(name, flowFor(service.id));
  const program = await TestProgram.start(page, 'Robot');
  await page.goto(program.signInAddress());
  await expect(page.getByRole('button', { name: 'Allow', exact: true })).toBeInViewport();
  await tabTo(page, 'Search projects and flows');
  await page.keyboard.type(name);
  await tabTo(page, name);
  await page.keyboard.press('Space');
  await expect(page.getByText('Chosen: 1 single flow')).toBeVisible();
  await tabTo(page, `Remove ${name}`);
  await tabTo(page, 'Allow');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Back in the program' })).toBeVisible();
  program.stop();
});

test('allows a program that signs in without a mouse', async ({ page }) => {
  const program = await TestProgram.start(page, 'Robot');
  await page.goto(program.signInAddress());
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Robot');
  // Enter must not allow anything before somebody has gone through the page.
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
  await tabTo(page, /^Only read/);
  await tabTo(page, /^Only what I choose/);
  await page.keyboard.press('ArrowDown', { delay: 50 });
  await expect(page.getByRole('radio', { name: /^All my flows/ })).toBeChecked();
  await tabTo(page, 'Allow');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Back in the program' })).toBeVisible();
  expect(await (await program.connect()).status()).toBe(200);
  program.stop();
});

test('goes on from the content of a page that was just opened', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('focus'));
  const name = unique('Focus');
  await api.createFinalized(name, flowFor(service.id));
  const main = page.getByRole('main');
  await page.goto(`/flows?q=${encodeURIComponent(name)}`);
  // Not with Tab, because the unfinished drafts of all other tests come before it.
  await page.getByRole('link', { name }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(main).toBeFocused();
  await tabTo(page, 'Flows', 'Tab', 1);

  await tabTo(page, 'New version');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Flow canvas')).toBeVisible();
  await expect(main).toBeFocused();
  await tabTo(page, 'Add stage', 'Tab', 1);

  const { id } = await api.send<EditorSession>('POST', '/editor-sessions', {
    name: unique('Empty'),
    projectId: await api.mainProject(),
  });
  await page.goto(`/editor/${id}`);
  await expect(page.getByRole('button', { name: 'Add the first stage' })).toBeVisible();
  await expect(main).toBeFocused();
  await tabTo(page, 'Add the first stage', 'Tab', 1);
});

test('shows the whole focus mark of the zoom buttons', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('zoom'));
  const { session } = await api.createDraft(unique('Zoom'), flowFor(service.id));
  await page.goto(`/editor/${session.id}`);
  await expect(page.getByRole('button', { name: 'No problems' })).toBeVisible();
  await tabTo(page, 'Zoom Out');
  const mark = await page.getByRole('button', { name: 'Zoom Out' }).evaluate((button) => {
    const box = button.closest('.react-flow__controls')?.getBoundingClientRect();
    const { left, right } = button.getBoundingClientRect();
    const { outlineOffset, outlineWidth, outlineStyle } = getComputedStyle(button);
    const reach = parseFloat(outlineOffset) + parseFloat(outlineWidth);
    return {
      outlineStyle,
      isInside: box !== undefined && left - reach >= box.left && right + reach <= box.right,
    };
  });
  expect(mark).toEqual({ outlineStyle: 'solid', isInside: true });
});
