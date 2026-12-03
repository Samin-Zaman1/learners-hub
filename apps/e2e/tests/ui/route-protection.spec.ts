import { test, expect } from '../../support/fixtures';

test.describe('Route protection', () => {
  for (const path of ['/dashboard', '/instructor']) {
    test(`a visitor who is not signed in is sent from ${path} to /login`, async ({ page }) => {
      await page.goto(path);

      await expect(page).toHaveURL(/\/login$/);
    });
  }

  test(
    'a student who opens the instructor area is sent to their own dashboard',
    {
      tag: '@known-bug',
      annotation: {
        type: 'bug',
        description:
          'apps/web/src/app/instructor/page.tsx returns its loading/error states before <RoleGuard>, so the guard ' +
          'never runs. The student stays on /instructor and sees "Error loading instructor dashboard: 403".',
      },
    },
    async ({ page, student, signInAs }) => {
      test.fail();
      await signInAs(student);

      await page.goto('/instructor');

      await expect(page).toHaveURL(/\/dashboard$/, { timeout: 5_000 });
    },
  );

  test('the API still refuses instructor data to a student who reaches the page', async ({ page, student, signInAs }) => {
    await signInAs(student);
    const instructorApiCall = page.waitForResponse((r) => r.url().includes('/api/instructor/'));

    await page.goto('/instructor');

    expect((await instructorApiCall).status()).toBe(403);
  });

  test('an instructor can open the instructor area', async ({ page, instructor, signInAs }) => {
    await signInAs(instructor);

    await page.goto('/instructor');

    await expect(page).toHaveURL(/\/instructor$/);
  });

  test('a stored token the API rejects is cleared and the user is sent to login', async ({ page }) => {
    // Set storage once (not with addInitScript, which would re-add the token after the redirect)
    await page.goto('/login');
    await page.evaluate(() => {
      localStorage.setItem('token', 'expired-or-forged-token');
      localStorage.setItem('userRole', 'STUDENT');
      localStorage.setItem('userEmail', 'someone@learnershub.test');
    });

    await page.goto('/dashboard');

    await expect(page).toHaveURL(/\/login$/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });
});
