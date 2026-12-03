import { test, expect } from '../../support/fixtures';
import { TasksPage } from '../../pages/TasksPage';
import { courseWithAssignedTask, createTask } from '../../support/flows';

test.describe('Student tasks page', () => {
  test('the summary tiles count the student\'s tasks by status', async ({ page, instructor, student, signInAs }) => {
    const { course, submissionId } = await courseWithAssignedTask(instructor, student);
    await createTask(instructor, course.id, { title: 'Second task' });
    await student.api.patch(`/student/tasks/${submissionId}`, { status: 'IN_PROGRESS', progress: 40 });
    await signInAs(student);
    const tasksPage = new TasksPage(page);

    await tasksPage.goto();

    await expect(tasksPage.heading).toBeVisible();
    await expect(tasksPage.statValue('Total Tasks')).toHaveText('2');
    await expect(tasksPage.statValue('Pending')).toHaveText('1');
    await expect(tasksPage.statValue('In Progress')).toHaveText('1');
    await expect(tasksPage.statValue('Completed')).toHaveText('0');
  });

  test(
    'a student sees a task their instructor assigned',
    {
      tag: '@known-bug',
      annotation: {
        type: 'bug',
        description:
          'The task list is always empty. apps/web/src/app/tasks/page.tsx reads submission.task.title, but ' +
          'GET /student/tasks returns a flat object (title, course, ...), so "if (!task) return null" skips every card.',
      },
    },
    async ({ page, instructor, student, signInAs }) => {
      test.fail();
      await courseWithAssignedTask(instructor, student, { title: 'Write the test plan' });
      await signInAs(student);
      const tasksPage = new TasksPage(page);

      await tasksPage.goto();

      await expect(tasksPage.heading).toBeVisible();
      await expect(tasksPage.taskCard('Write the test plan')).toBeVisible({ timeout: 5_000 });
    },
  );
});
