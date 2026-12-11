import { test, expect } from '../../support/fixtures';
import { EnrollPage } from '../../pages/EnrollPage';
import { CoursesPage } from '../../pages/CoursesPage';
import { createActiveCourse } from '../../support/flows';

test.describe('Enrolling in a course from the UI', () => {
  let enrollPage: EnrollPage;

  test.beforeEach(async ({ page, student, signInAs }) => {
    await signInAs(student);
    enrollPage = new EnrollPage(page);
    await enrollPage.goto();
    await expect(enrollPage.heading).toBeVisible();
  });

  test('a student previews a course by code and enrolls', async ({ page, instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor, {
      title: 'UI Enrollment 101',
      description: 'Learn by clicking',
    });

    await enrollPage.preview(invitationCode);

    await expect(enrollPage.previewDialog).toBeVisible();
    await expect(enrollPage.previewDialog.getByRole('heading', { name: 'UI Enrollment 101' })).toBeVisible();
    await expect(enrollPage.previewDialog.getByText(course.code)).toBeVisible();
    await expect(enrollPage.detail('Description')).toHaveText('Learn by clicking');
    await expect(enrollPage.detail('Enrollment')).toHaveText('0 students enrolled');

    await enrollPage.enrollButton.click();

    await expect(page).toHaveURL(/\/courses$/);
    const enrolled = await (await student.api.get('/courses/enrolled')).json();
    expect(enrolled.map((c: { id: string }) => c.id)).toEqual([course.id]);
  });

  test(
    'after enrolling, My Courses lists the course',
    {
      tag: '@known-bug',
      annotation: {
        type: 'bug',
        description:
          'CRITICAL: /courses crashes with "Objects are not valid as a React child" as soon as the student ' +
          'has a course. The page renders {course.instructor}, but the API returns an object ' +
          '(apps/web/src/app/courses/page.tsx:170).',
      },
    },
    async ({ page, instructor, student }) => {
      test.fail();
      const { invitationCode } = await createActiveCourse(instructor, { title: 'Shows Up 101' });
      await student.api.post('/courses/enroll', { invitationCode });

      const coursesPage = new CoursesPage(page);
      await coursesPage.goto();

      await expect(coursesPage.courseCard('Shows Up 101')).toBeVisible({ timeout: 5_000 });
    },
  );

  test('cancelling the preview does not enroll the student', async ({ instructor, student }) => {
    const { invitationCode } = await createActiveCourse(instructor);

    await enrollPage.preview(invitationCode);
    await enrollPage.cancelButton.click();

    await expect(enrollPage.previewDialog).toBeHidden();
    expect(await (await student.api.get('/courses/enrolled')).json()).toEqual([]);
  });

  test('lowercase input is turned into an uppercase code', async ({ instructor }) => {
    const { invitationCode } = await createActiveCourse(instructor);

    await enrollPage.codeInput.fill(invitationCode.toLowerCase());

    await expect(enrollPage.codeInput).toHaveValue(invitationCode);
  });

  test('an unknown code shows the API error under the field', async () => {
    await enrollPage.preview('ZZZZ-ZZZZ');

    await expect(enrollPage.error('Course not found with this invitation code')).toBeVisible();
    await expect(enrollPage.previewDialog).toBeHidden();
  });

  test('the Preview button is disabled until a code is typed', async () => {
    await expect(enrollPage.previewButton).toBeDisabled();

    await enrollPage.codeInput.fill('A');

    await expect(enrollPage.previewButton).toBeEnabled();
  });

  test(
    'the preview shows the instructor\'s email',
    {
      tag: '@known-bug',
      annotation: {
        type: 'bug',
        description:
          'The API sends "instructor" as an email string, but the dialog reads coursePreview.instructor?.email, ' +
          'so it always shows "N/A" (apps/web/src/app/courses/enroll/page.tsx).',
      },
    },
    async ({ instructor }) => {
      test.fail();
      const { invitationCode } = await createActiveCourse(instructor);

      await enrollPage.preview(invitationCode);

      await expect(enrollPage.detail('Instructor')).toHaveText(instructor.email, { timeout: 5_000 });
    },
  );
});
