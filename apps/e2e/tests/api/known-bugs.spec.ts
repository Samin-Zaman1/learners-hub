import { test, expect } from '../../support/fixtures';
import { courseWithAssignedTask } from '../../support/flows';
import { DEFAULT_PASSWORD, uniqueEmail } from '../../support/test-data';

/**
 * Defects found by this suite. Each test asserts the CORRECT behaviour and is marked test.fail(),
 * so the run stays green while the bug is open. When a fix lands, Playwright reports the test as
 * "expected to fail, but passed" -- the signal to delete the test.fail() line.
 *
 * Run only these with: npx playwright test --grep @known-bug
 */
test.describe('Known bugs', { tag: '@known-bug' }, () => {
  test(
    'public signup must not create an ADMIN account',
    {
      annotation: {
        type: 'bug',
        description:
          'CRITICAL privilege escalation: POST /auth/signup saves whatever "role" the client sends, ' +
          'so anyone can register as ADMIN and use /api/admin/*.',
      },
    },
    async ({ anon }) => {
      test.fail();
      const email = uniqueEmail('admin-attempt');

      const signup = await anon.post('/auth/signup', { email, password: DEFAULT_PASSWORD, role: 'ADMIN' });

      expect(signup.status()).toBe(400);
    },
  );

  test(
    'a student cannot award themselves points',
    {
      annotation: {
        type: 'bug',
        description:
          'CRITICAL: PATCH /student/tasks/:id spreads the request body straight into the update, ' +
          'so a student can send { points, grade, feedback, gradedBy } and grade their own work.',
      },
    },
    async ({ instructor, student }) => {
      test.fail();
      const { submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });

      await student.api.patch(`/student/tasks/${submissionId}`, { points: 999, feedback: 'Perfect!' });

      const [task] = await (await student.api.get('/student/tasks')).json();
      expect(task.points).toBeNull();
    },
  );

  test(
    'graded tasks are counted in the student statistics',
    {
      annotation: {
        type: 'bug',
        description:
          'Grading sets status GRADED, but getTaskStatistics only counts "COMPLETED with points" as graded. ' +
          'Graded work drops out of completedTasks, gradedTasks, completionRate and averageGrade.',
      },
    },
    async ({ instructor, student }) => {
      test.fail();
      const { course, task, submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });
      await student.api.patch(`/student/tasks/${submissionId}`, { status: 'COMPLETED' });
      await instructor.api.patch(
        `/instructor/courses/${course.id}/tasks/${task.id}/submissions/${submissionId}`,
        { points: 8 },
      );

      const stats = await (await student.api.get('/student/tasks/statistics')).json();

      expect(stats).toMatchObject({ gradedTasks: 1, completionRate: 100, averageGrade: 80 });
    },
  );

  test(
    'signup with an unknown role is a 400, not a 500',
    {
      annotation: {
        type: 'bug',
        description:
          'The signup body is not validated, so role "WIZARD" reaches Prisma and fails with a 500 ' +
          'that includes the Prisma error and server file paths.',
      },
    },
    async ({ anon }) => {
      test.fail();

      const response = await anon.post('/auth/signup', {
        email: uniqueEmail('bad-role'),
        password: DEFAULT_PASSWORD,
        role: 'WIZARD',
      });

      expect(response.status()).toBe(400);
    },
  );
});
