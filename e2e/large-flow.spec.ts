import { expect, test } from '@playwright/test';
import type { FlowGraph, Stage } from '../src/api/types';
import { TestApi, unique } from './support/api';
import { Builder } from './support/builder';

const STAGES = 200; // The most that the server accepts.
const ROWS = 40;

function largeFlow(serviceId: number): FlowGraph {
  const keyOf = (index: number) => `00000000-0000-0000-0000-${String(index).padStart(12, '0')}`;
  const stages = Array.from({ length: STAGES }, (_, index): Stage => ({
    stageKey: keyOf(index),
    serviceId,
    name: `Stage ${index}`,
    type: 'API',
    storagePolicy: 'CLIENT',
    ttlMs: 60_000,
    contextWhitelist: null,
    positionX: Math.floor(index / ROWS) * 300,
    positionY: (index % ROWS) * 164,
    validator: null,
    identifier: {
      requestMatcher: `request.method == "POST" && request.path == "/stage/${index}"`,
      resolutionPolicy: index === 0 ? 'INITIALIZE' : 'COOKIE_ONLY',
      lookupParams: null,
      indexParams: null,
    },
  }));
  return {
    contextPropagationEnabled: true,
    sharesRequests: false,
    stages,
    connectors: stages.slice(1).map((stage, index) => ({
      fromStageKey: keyOf(index),
      toStageKey: stage.stageKey,
    })),
  };
}

test('typing and dragging stay quick with 200 stages', async ({ page, browserName }) => {
  // Three frames take 50.1 ms. React is slower in Firefox and WebKit during development, but the built
  // console keeps up with every frame there.
  const limit = browserName === 'chromium' ? 55 : 100;
  const api = new TestApi(page);
  const service = await api.createService(unique('large'));
  const { session } = await api.createDraft(unique('Large'), largeFlow(service.id));
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await expect(page.getByRole('heading', { name: 'Flow settings' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('Stage 5');
  await page.getByRole('option', { name: 'Stage 5', exact: true }).click();
  await expect(builder.field('Name')).toHaveValue('Stage 5');
  if (browserName === 'webkit') {
    // Playwright's WebKit paints without graphics hardware, so that even five stages take over 100 ms for a
    // frame. Safari on a Mac keeps up. Without the painting, what is left is the work of the console.
    await page.addStyleTag({ content: '#root { opacity: 0 }' });
  }

  await page.evaluate(() => {
    const frames: number[] = [];
    let last = performance.now();
    const next = (now: number) => {
      frames.push(now - last);
      last = now;
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
    Object.assign(window, { frames });
  });
  const slowFrames = () =>
    page.evaluate(() => {
      const { frames } = window as unknown as { frames: number[] };
      const sorted = frames.splice(0).sort((a, b) => a - b);
      return { count: sorted.length, p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0 };
    });

  await slowFrames();
  await builder.field('Name').pressSequentially(' with a longer name', { delay: 30 });
  const typing = await slowFrames();

  const box = await builder.stage('Stage 5').first().boundingBox();
  if (!box) {
    throw new Error('The stage is not on screen');
  }
  await page.mouse.move(box.x + 40, box.y + 20);
  await page.mouse.down();
  await slowFrames();
  for (let step = 0; step < 40; step += 1) {
    await page.mouse.move(box.x + 40 + step * 4, box.y + 20 + step * 2);
    await page.waitForTimeout(16);
  }
  const dragging = await slowFrames();
  await page.mouse.up();

  test
    .info()
    .annotations.push({ type: 'frames', description: JSON.stringify({ typing, dragging }) });
  expect(typing.p95).toBeLessThan(limit);
  expect(dragging.p95).toBeLessThan(limit);
  await expect(page.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();
});
