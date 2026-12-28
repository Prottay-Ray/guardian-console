import { expect, test, type Page } from '@playwright/test';
import type { FlowGraph, Project, Service, Stage } from '../src/api/types';
import { TestApi, unique } from './support/api';
import { Builder } from './support/builder';

const STAGES = 200; // The most that the server accepts.
const ROWS = 40;
const SERVICES = 200;
const FEW = 5;

function flowOf(count: number, serviceId: number): FlowGraph {
  const keyOf = (index: number) => `00000000-0000-0000-0000-${String(index).padStart(12, '0')}`;
  const stages = Array.from({ length: count }, (_, index): Stage => ({
    stageKey: keyOf(index),
    serviceId,
    name: `Stage ${index}`,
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

/** A project of its own, so that the services of other tests do not count. */
async function openFlow(page: Page, stages: number, services: number): Promise<Builder> {
  const api = new TestApi(page);
  const project = await api.send<Project>('POST', '/projects', { name: unique('Size') });
  const first = await api.createService(unique('large'), project.id);
  for (let left = services - 1; left > 0; left -= 20) {
    const some = Array.from({ length: Math.min(left, 20) });
    await Promise.all(
      some.map((): Promise<Service> => api.createService(unique('other'), project.id)),
    );
  }
  const graph = flowOf(stages, first.id);
  const { session } = await api.createDraft(unique('Large'), graph, project.id);
  const builder = new Builder(page);
  await page.goto(`/editor/${session.id}`);
  await expect(page.getByRole('heading', { name: 'Flow settings' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('Stage 3');
  await page.getByRole('option', { name: 'Stage 3', exact: true }).click();
  await expect(builder.field('Name')).toHaveValue('Stage 3');
  return builder;
}

interface Cost {
  /** 95 of 100 frames came faster, in milliseconds. */
  frame: number;
  /** What the page computed, in milliseconds. Other programs on the computer do not count. Only in Chrome. */
  work: number | null;
}

/** What typing 19 letters and dragging a stage 40 times cost. */
async function measure(builder: Builder, isChromium: boolean) {
  const { page } = builder;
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
  const devTools = isChromium ? await page.context().newCDPSession(page) : null;
  await devTools?.send('Performance.enable', { timeDomain: 'threadTicks' });
  const worked = async () => {
    const all = await devTools?.send('Performance.getMetrics');
    return (all?.metrics.find((it) => it.name === 'TaskDuration')?.value ?? 0) * 1000;
  };
  const costOf = async (action: () => Promise<void>): Promise<Cost> => {
    await page.evaluate(() => (window as unknown as { frames: number[] }).frames.splice(0));
    const before = await worked();
    await action();
    const after = await worked();
    const frames = await page.evaluate(() =>
      (window as unknown as { frames: number[] }).frames.splice(0).sort((a, b) => a - b),
    );
    const frame = frames[Math.floor(frames.length * 0.95)] ?? 0;
    return { frame, work: devTools && after - before };
  };

  const typing = await costOf(() =>
    builder.field('Name').pressSequentially(' with a longer name', { delay: 30 }),
  );
  const box = await builder.stage('Stage 3').first().boundingBox();
  if (!box) {
    throw new Error('The stage is not on screen');
  }
  await page.mouse.move(box.x + 40, box.y + 20);
  await page.mouse.down();
  const dragging = await costOf(async () => {
    for (let step = 0; step < 40; step += 1) {
      await page.mouse.move(box.x + 40 + step * 4, box.y + 20 + step * 2);
      await page.waitForTimeout(16);
    }
  });
  await page.mouse.up();
  await expect(page.getByRole('status').filter({ hasText: 'Changes kept' })).toBeVisible();
  return { typing, dragging };
}

test('typing and dragging stay as quick with 200 stages and 200 services as with a few', async ({
  page,
  browserName,
}) => {
  test.setTimeout(90_000);
  const isChromium = browserName === 'chromium';
  // Playwright's WebKit paints without graphics hardware, so that even five stages take over 100 ms for a
  // frame. Safari on a Mac keeps up. Without the painting, what is left is the work of the console.
  const hidePainting = async () => {
    if (browserName === 'webkit') {
      await page.addStyleTag({ content: '#root { opacity: 0 }' });
    }
  };
  const smallFlow = await openFlow(page, FEW, 1);
  await hidePainting();
  const small = await measure(smallFlow, isChromium);
  const largeFlow = await openFlow(page, STAGES, SERVICES);
  await hidePainting();
  const large = await measure(largeFlow, isChromium);
  test.info().annotations.push({ type: 'cost', description: JSON.stringify({ small, large }) });

  // Three frames take 50.1 ms. React is slower in Firefox and WebKit during development. A slow computer
  // needs longer for a small flow as well, so there the large one is compared with that.
  const limit = isChromium ? 55 : 100;
  // How much more work the large flow may be. Typing took 1.5 times as much, and dragging, where the
  // browser moves something among 200 stages, 2.9 times.
  const factors = { typing: 2, dragging: 4 };
  for (const action of ['typing', 'dragging'] as const) {
    const [few, many] = [small[action], large[action]];
    expect.soft(many.frame, `frames while ${action}`).toBeLessThan(Math.max(limit, few.frame * 2));
    if (few.work !== null) {
      expect.soft(many.work, `work while ${action}`).toBeLessThan(few.work * factors[action]);
    }
  }
});
