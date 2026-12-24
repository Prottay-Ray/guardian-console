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
  await expect(page.getByText('No flow matches')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New flow' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('table', { name: 'Flows' })).toBeVisible();
  await expect(page).toHaveURL(/\/flows$/);
});
