import { test, expect } from '../../support/fixtures';
import { CoursesPage } from '../../pages/CoursesPage';

test.describe('My Courses page', () => {
  test.beforeEach(async ({ student, signInAs }) => {
    await signInAs(student);
  });

  test('a new student sees the empty state', async ({ page }) => {
    const coursesPage = new CoursesPage(page);

    await coursesPage.goto();

    await expect(coursesPage.heading).toBeVisible();
    await expect(page.getByText('No courses enrolled yet')).toBeVisible();
  });

  test('shows an error message when the courses API fails', async ({ page }) => {
    // Network mocking: force the API to fail without touching the backend
    await page.route('**/api/courses/enrolled', (route) =>
      route.fulfill({ status: 500, json: { statusCode: 500, message: 'Internal server error' } }),
    );
    const coursesPage = new CoursesPage(page);

    await coursesPage.goto();

    await expect(page.getByText('Failed to load courses. Please try again later.')).toBeVisible();
  });

  test('renders courses returned by the API (mocked response)', async ({ page }) => {
    await page.route('**/api/courses/enrolled', (route) =>
      route.fulfill({
        json: [
          {
            id: 'mock-course-1',
            title: 'Mocked Course',
            code: 'MOCK101',
            description: 'Served by page.route',
            instructor: 'teacher@learnershub.test', // the shape the page expects (see the known bug in enroll.spec.ts)
            color: '#667eea',
            credits: 3,
            semester: 'Fall 2026',
            status: 'ACTIVE',
            enrollmentStatus: 'ACTIVE',
          },
        ],
      }),
    );
    const coursesPage = new CoursesPage(page);

    await coursesPage.goto();

    await expect(coursesPage.courseCard('Mocked Course')).toBeVisible();
    await expect(page.getByText('No courses enrolled yet')).toBeHidden();
  });
});
