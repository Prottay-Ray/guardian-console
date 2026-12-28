import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Checks the page as it is now with the rules for WCAG 2.2 A and AA. */
export async function expectAccessible(page: Page, screen: string, part = 'html'): Promise<void> {
  // Colors halfway through a transition say nothing about the design.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      // Something that is loading never stops moving.
      .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
      .every((animation) => animation.playState !== 'running'),
  );
  // Everything that passed would come back too, through a second tab, and take more than half of the time. The second tab
  // is only needed for frames of other sites, and the console has none.
  const { violations } = await new AxeBuilder({ page })
    .options({ resultTypes: ['violations'] })
    .setLegacyMode()
    .include(part)
    .withTags(TAGS)
    .analyze();
  const found = violations.map(({ id, nodes }) => ({
    id,
    elements: nodes
      .slice(0, 3)
      .map((node) => `${String(node.target)} ${node.failureSummary ?? ''}`),
  }));
  expect.soft(found, screen).toEqual([]);
}
