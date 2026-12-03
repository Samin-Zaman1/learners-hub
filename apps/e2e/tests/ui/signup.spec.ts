import { test, expect } from '../../support/fixtures';
import { SignupPage } from '../../pages/SignupPage';
import { DEFAULT_PASSWORD, uniqueEmail } from '../../support/test-data';

test.describe('Signup page', () => {
  let signupPage: SignupPage;

  test.beforeEach(async ({ page }) => {
    signupPage = new SignupPage(page);
    await signupPage.goto();
    await expect(signupPage.heading).toBeVisible();
  });

  test('the submit button follows the selected role', async () => {
    await expect(signupPage.submitButton).toHaveText('Create Student Account');

    await signupPage.instructorToggle.click();

    await expect(signupPage.instructorToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(signupPage.submitButton).toHaveText('Create Instructor Account');
  });

  test('an instructor signs up and the account is saved with that role', async ({ db }) => {
    const email = uniqueEmail('ui-signup');

    await signupPage.signUp({ role: 'INSTRUCTOR', email, password: DEFAULT_PASSWORD });

    await expect(signupPage.message('Signup successful! You can now log in.')).toBeVisible();
    const user = await db.one(`SELECT role, verified FROM "User" WHERE email = $1`, [email]);
    expect(user).toEqual({ role: 'INSTRUCTOR', verified: true });
  });

  test('an email that is already registered is rejected', async ({ student }) => {
    await signupPage.signUp({ email: student.email, password: DEFAULT_PASSWORD });

    await expect(signupPage.message('Email already in use')).toBeVisible();
  });

  test('a malformed email is blocked by the browser\'s built-in validation', async ({ page }) => {
    // This form has no noValidate, so the browser stops the submit before the app's own check runs
    let signupCalled = false;
    page.on('request', (request) => {
      if (request.url().includes('/auth/signup')) signupCalled = true;
    });

    await signupPage.signUp({ email: 'nope@', password: DEFAULT_PASSWORD });

    const typeMismatch = await signupPage.emailInput.evaluate((el: HTMLInputElement) => el.validity.typeMismatch);
    expect(typeMismatch).toBe(true);
    expect(signupCalled).toBe(false);
  });

  const validationCases = [
    { name: 'a password under 6 characters', email: 'x@learnershub.test', password: '12345', message: 'Password must be at least 6 characters long.' },
    { name: 'passwords that do not match', email: 'x@learnershub.test', password: DEFAULT_PASSWORD, confirmPassword: 'different', message: 'Passwords do not match.' },
  ];

  for (const { name, message, ...details } of validationCases) {
    test(`client-side validation: ${name}`, async ({ page }) => {
      let signupCalled = false;
      page.on('request', (request) => {
        if (request.url().includes('/auth/signup')) signupCalled = true;
      });

      await signupPage.signUp(details);

      await expect(signupPage.message(message)).toBeVisible();
      expect(signupCalled).toBe(false);
    });
  }
});
