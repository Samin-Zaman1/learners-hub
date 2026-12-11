import { Locator, Page } from '@playwright/test';

export class SignupPage {
  readonly heading: Locator;
  readonly studentToggle: Locator;
  readonly instructorToggle: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly submitButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Join Learners Hub' });
    this.studentToggle = page.getByRole('button', { name: /Student$/ });
    this.instructorToggle = page.getByRole('button', { name: /Instructor$/ });
    this.emailInput = page.getByPlaceholder('Enter your email');
    this.passwordInput = page.getByPlaceholder('Create a password');
    this.confirmPasswordInput = page.getByPlaceholder('Re-enter your password');
    this.submitButton = page.getByRole('button', { name: /^Create (Student|Instructor) Account$/ });
  }

  async goto() {
    await this.page.goto('/signup');
  }

  async signUp(details: {
    role?: 'STUDENT' | 'INSTRUCTOR';
    email: string;
    password: string;
    confirmPassword?: string;
  }) {
    if (details.role === 'INSTRUCTOR') await this.instructorToggle.click();
    await this.emailInput.fill(details.email);
    await this.passwordInput.fill(details.password);
    await this.confirmPasswordInput.fill(details.confirmPassword ?? details.password);
    await this.submitButton.click();
  }

  message(text: string | RegExp): Locator {
    return this.page.getByText(text);
  }
}
