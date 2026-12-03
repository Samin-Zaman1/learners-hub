import { Locator, Page } from '@playwright/test';

export class EnrollPage {
  readonly heading: Locator;
  readonly codeInput: Locator;
  readonly previewButton: Locator;
  readonly previewDialog: Locator;
  readonly enrollButton: Locator;
  readonly cancelButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Enroll in a Course' });
    this.codeInput = page.getByPlaceholder('XXXX-XXXX');
    this.previewButton = page.getByRole('button', { name: 'Preview' });
    this.previewDialog = page.getByRole('dialog', { name: 'Course Preview' });
    this.enrollButton = this.previewDialog.getByRole('button', { name: 'Enroll Now' });
    this.cancelButton = this.previewDialog.getByRole('button', { name: 'Cancel' });
  }

  async goto() {
    await this.page.goto('/courses/enroll');
  }

  async preview(code: string) {
    await this.codeInput.fill(code);
    await this.previewButton.click();
  }

  /** The value shown under a label in the preview dialog, e.g. detail('Instructor'). */
  detail(label: string): Locator {
    return this.previewDialog
      .getByText(label, { exact: true })
      .locator('xpath=following-sibling::*[1]');
  }

  error(text: string | RegExp): Locator {
    return this.page.getByText(text);
  }
}
