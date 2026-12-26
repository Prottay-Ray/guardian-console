import { expect, type Locator, type Page } from '@playwright/test';

/** Drives the flow builder the way a person does. */
export class Builder {
  readonly settings: Locator;
  readonly canvas: Locator;

  constructor(readonly page: Page) {
    this.settings = page.getByRole('complementary', { name: 'Settings' });
    this.canvas = page.getByLabel('Flow canvas');
  }

  stage(name: string): Locator {
    return this.canvas.locator('.react-flow__node').filter({ hasText: name });
  }

  async select(name: string): Promise<void> {
    await this.page.getByRole('button', { name: 'Fit View' }).click();
    await this.stage(name).click();
    await expect(this.field('Name')).toHaveValue(name);
  }

  field(label: string): Locator {
    return this.settings.getByLabel(label, { exact: true });
  }

  async addStage(service: string, name: string, path: string): Promise<void> {
    await this.page
      .getByRole('complementary', { name: 'Services' })
      .getByRole('button', { name: service })
      .click();
    await this.describeStage(name, path);
  }

  /** Fills in a stage that was just added. */
  async describeStage(name: string, path: string): Promise<void> {
    await expect(this.field('Name')).toBeFocused();
    await this.field('Name').fill(name);
    await this.field('Path').fill(path);
  }

  async keepRun(where: 'Client-side' | 'Server-side', amount: string, unit: string): Promise<void> {
    await this.settings.getByRole('radio', { name: new RegExp(`^${where}`) }).click();
    await this.setDuration('Keep it for', 'Keep it for unit', amount, unit);
  }

  async setDuration(label: string, unitLabel: string, amount: string, unit: string): Promise<void> {
    await this.field(unitLabel).click();
    await this.page.getByRole('option', { name: unit, exact: true }).click();
    await this.field(label).fill(amount);
  }

  async addGroup(field: 'lookupParams' | 'indexParams', name: string, values: string[]) {
    const block = this.settings.locator(`[data-field="identifier.${field}"]`);
    await block.getByRole('button', { name: 'Add a group' }).click();
    await block
      .getByLabel(/^Group \d+, name$/)
      .last()
      .fill(name);
    for (const [index, value] of values.entries()) {
      if (index > 0) {
        await block.getByRole('button', { name: 'Add a value' }).last().click();
      }
      await block
        .getByLabel(new RegExp(`^Group \\d+, value ${index + 1}$`))
        .last()
        .fill(value);
    }
  }

  async expectNoProblems(): Promise<void> {
    await expect(this.page.getByRole('button', { name: 'No problems' })).toBeVisible();
  }
}
