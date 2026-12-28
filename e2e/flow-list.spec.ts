import { expect, test } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';

const PAGE_SIZE = 50;

test('finds, filters and sorts more flows than fit on one page', async ({ page }) => {
  const api = new TestApi(page);
  const [service, other] = [
    await api.createService(unique('listed')),
    await api.createService(unique('unused')),
  ];
  const name = unique('List');
  const create = (number: number) =>
    api.createDraft(`${name} ${String(number).padStart(2, '0')}`, flowFor(service.id));
  for (let start = 0; start < PAGE_SIZE; start += 10) {
    await Promise.all(Array.from({ length: 10 }, (_, index) => create(start + index)));
  }
  await create(PAGE_SIZE);

  await page.goto('/flows');
  const links = page.getByRole('table', { name: 'Flows' }).getByRole('link', { name });
  // Until the search starts, the rows and "Load more" belong to the whole list.
  const search = page.waitForResponse((response) => response.url().includes('name='));
  await page.getByRole('searchbox', { name: 'Filter by name' }).fill(name.toUpperCase());
  await search;
  await expect(links).toHaveCount(PAGE_SIZE);
  await expect(links.first()).toHaveText(`${name} 50`);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(links).toHaveCount(PAGE_SIZE + 1);
  await expect(page.getByRole('button', { name: 'Load more' })).toBeHidden();

  await page.getByRole('columnheader', { name: 'Name' }).getByRole('button').click();
  await expect(links.first()).toHaveText(`${name} 00`);
  await expect(links).toHaveCount(PAGE_SIZE);

  await page.getByRole('combobox', { name: 'Where it runs' }).click();
  await page.getByRole('option', { name: 'Not running in Production' }).click();
  await page.getByRole('combobox', { name: 'Newest version' }).click();
  await page.getByRole('option', { name: 'Newest is a draft' }).click();
  await expect(page).toHaveURL(/running=false/);
  await expect(links).toHaveCount(PAGE_SIZE);
  await page.reload();
  await expect(links.first()).toHaveText(`${name} 00`);

  await page.goto(`/flows?service=${other.id}`);
  // It says "saved" when another test has just left an unsaved one, which is shown above.
  await expect(page.getByText(/^No (saved )?flow matches$/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'New flow' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('table', { name: 'Flows' })).toBeVisible();
  await expect(page).toHaveURL(/\/flows$/);
});

test('shows the newest unsaved flows, and finds the others', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('unsaved'));
  const projectId = await api.mainProject();
  const name = unique('Unsaved');
  for (let number = 1; number <= 4; number += 1) {
    const session = await api.send<{ id: string; editRevision: number }>(
      'POST',
      '/editor-sessions',
      { name: `${name} ${number}`, projectId },
    );
    await api.send('PUT', `/editor-sessions/${session.id}/graph`, {
      editRevision: session.editRevision,
      graph: flowFor(service.id),
    });
  }

  await page.goto('/flows');
  const unsaved = page.getByRole('region', { name: 'Your unsaved flows' });
  await expect(unsaved.getByRole('listitem')).toHaveCount(3);
  await page.getByRole('searchbox', { name: 'Filter by name' }).fill(name.toUpperCase());
  const showAll = unsaved.getByRole('button', { name: 'Show all 4', exact: true });
  await expect(showAll).toBeVisible();
  await expect(page.getByText('No saved flow matches')).toBeVisible();
  await expect(unsaved.getByRole('listitem').first()).toContainText(`${name} 4`);
  await showAll.press('Enter');
  await expect(unsaved.getByRole('listitem')).toHaveCount(4);
  await page.keyboard.press('Tab');
  await expect(unsaved.getByRole('link', { name: 'Continue editing' }).first()).toBeFocused();

  // Nobody else has to scroll past them.
  for (let left = 3; left >= 0; left -= 1) {
    await unsaved.getByRole('button', { name: 'Discard changes' }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Discard changes' }).click();
    await expect(unsaved.getByRole('listitem')).toHaveCount(left);
  }
});
