import { expect, test, type Page } from '@playwright/test';
import { flowFor, TestApi, unique } from './support/api';

const bottomOf = async (page: Page) => {
  const canvas = page.getByRole('application', { name: /^Stages/ });
  await expect(canvas).toBeVisible();
  const box = await page.locator('#content section').filter({ has: canvas }).boundingBox();
  return Math.round((box?.y ?? 0) + (box?.height ?? 0));
};

test(
  'the pages with a canvas use the whole window',
  { tag: '@every-browser' },
  async ({ page }) => {
    const api = new TestApi(page);
    const service = await api.createService(unique('service'));
    const version = await api.createFinalized(unique('Window'), flowFor(service.id));
    await api.finalizeNext(version, flowFor(service.id));
    const flow = `/flows/${version.flowId}`;
    for (const [width, height] of [
      [1440, 900],
      [2560, 1440],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const path of [flow, `${flow}/versions/${version.id}`, `${flow}/compare`]) {
        await page.goto(path);
        await expect.poll(() => bottomOf(page), path).toBe(height - 24);
      }
    }
  },
);

test('a long description moves the overview, and the tabs stay where they are', async ({
  page,
}) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('service'));
  const { flowId } = await api.createFinalized(unique('Long'), flowFor(service.id));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/flows/${flowId}?tab=settings`);
  await page.getByLabel('Description').fill('What this flow protects, and why. '.repeat(12));
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('header').getByText(/What this flow protects/)).toBeVisible();
  const tabs = page.getByRole('tablist', { name: 'Flow' });
  const before = await tabs.boundingBox();
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect.poll(() => bottomOf(page)).toBe(1000 - 24);
  expect(await tabs.boundingBox()).toEqual(before);
});

test('a long flow opens at its first stage, large enough to read', async ({ page }) => {
  const api = new TestApi(page);
  const service = await api.createService(unique('service'));
  const graph = flowFor(service.id);
  const stages = [...Array(15).keys()].flatMap((index) =>
    graph.stages.slice(0, 1).map((first) => ({
      ...first,
      stageKey: crypto.randomUUID(),
      name: `Step ${index + 1}`,
      positionX: 0,
      positionY: index * 164,
    })),
  );
  const { version } = await api.createDraft(unique('Steps'), { ...graph, stages, connectors: [] });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`/flows/${version.flowId}`);
  const stage = (number: number) =>
    page.locator('.react-flow__node').filter({ hasText: new RegExp(`^Step ${number}(?!\\d)`) });
  await expect(stage(1)).toBeInViewport({ ratio: 0.99 });
  await expect(stage(15)).not.toBeInViewport();
  expect((await stage(1).boundingBox())?.height).toBeGreaterThan(60);
  await page.getByRole('button', { name: 'Fit View' }).click();
  await expect(stage(15)).toBeInViewport({ ratio: 0.99 });
});
