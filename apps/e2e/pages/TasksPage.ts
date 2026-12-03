import { Locator, Page } from '@playwright/test';

export class TasksPage {
  readonly heading: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'My Tasks' });
  }

  async goto() {
    await this.page.goto('/tasks');
  }

  /** The number above a summary label, e.g. statValue('Pending'). */
  statValue(label: string): Locator {
    return this.page
      .getByText(label, { exact: true })
      .locator('xpath=preceding-sibling::*[1]');
  }

  taskCard(title: string): Locator {
    return this.page.getByRole('heading', { name: title });
  }
}
