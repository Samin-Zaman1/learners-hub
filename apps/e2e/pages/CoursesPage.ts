import { Locator, Page } from '@playwright/test';

export class CoursesPage {
  readonly heading: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'My Courses', level: 4 });
  }

  async goto() {
    await this.page.goto('/courses');
  }

  courseCard(title: string): Locator {
    return this.page.getByRole('heading', { name: title });
  }
}
