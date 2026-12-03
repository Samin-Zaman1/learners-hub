import { test, expect } from '../../support/fixtures';
import { LoginPage } from '../../pages/LoginPage';

test.describe('Login page', () => {
  let loginPage: LoginPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    await loginPage.goto();
    await expect(loginPage.heading).toBeVisible();
  });

  test('a student signs in and lands on the student dashboard', async ({ page, student }) => {
    await loginPage.login(student.email, student.password);

    await expect(loginPage.message(`Logged in as student: ${student.email}`)).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(await page.evaluate(() => localStorage.getItem('userRole'))).toBe('STUDENT');
  });

  test('an instructor signs in and lands on the instructor dashboard', async ({ page, instructor }) => {
    await loginPage.login(instructor.email, instructor.password);

    await expect(page).toHaveURL(/\/instructor$/);
  });

  test('a wrong password shows the API error and stays on the page', async ({ page, student }) => {
    await loginPage.login(student.email, 'not-my-password');

    await expect(loginPage.message('Invalid credentials')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });

  test('an invalid email is caught before any request is sent', async ({ page }) => {
    const loginRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/auth/login')) loginRequests.push(request.url());
    });

    await loginPage.login('not-an-email', 'whatever');

    await expect(loginPage.message('Please enter a valid email address.')).toBeVisible();
    expect(loginRequests).toEqual([]);
  });

  test('the eye icon toggles password visibility', async () => {
    await loginPage.passwordInput.fill('secret123');
    await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');

    await loginPage.showPasswordButton.click();

    await expect(loginPage.passwordInput).toHaveAttribute('type', 'text');
  });

  test('the sign-up link opens the signup page', async ({ page }) => {
    await loginPage.signUpLink.click();

    await expect(page).toHaveURL(/\/signup$/);
  });
});
