import { test, expect } from '../../support/fixtures';
import { courseWithAssignedTask } from '../../support/flows';

test.describe('DB: deleting data', () => {
  test('deleting a course removes its enrollments, tasks and submissions', async ({ db, instructor, student }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student);

    const response = await instructor.api.delete(`/instructor/courses/${course.id}`);
    expect(response.status()).toBe(204);

    expect(await db.count(`SELECT count(*) FROM "Course" WHERE id = $1`, [course.id])).toBe(0);
    expect(await db.count(`SELECT count(*) FROM "Enrollment" WHERE "courseId" = $1`, [course.id])).toBe(0);
    expect(await db.count(`SELECT count(*) FROM "Task" WHERE id = $1`, [task.id])).toBe(0);
    expect(await db.count(`SELECT count(*) FROM "TaskSubmission" WHERE id = $1`, [submissionId])).toBe(0);
  });

  test('deleting a course keeps the student\'s activity history, unlinked from the course', async ({ db, instructor, student }) => {
    const { course, submissionId } = await courseWithAssignedTask(instructor, student);
    await student.api.patch(`/student/tasks/${submissionId}`, { status: 'COMPLETED' });

    await instructor.api.delete(`/instructor/courses/${course.id}`);

    const activities = await db.query(`SELECT type, "courseId" FROM "Activity" WHERE "userId" = $1`, [student.id]);
    expect(activities).toEqual([{ type: 'SUBMISSION', courseId: null }]);
  });

  test('deleting the course leaves the student account intact', async ({ db, instructor, student }) => {
    const { course } = await courseWithAssignedTask(instructor, student);

    await instructor.api.delete(`/instructor/courses/${course.id}`);

    expect(await db.count(`SELECT count(*) FROM "User" WHERE id = $1`, [student.id])).toBe(1);
    expect((await student.api.get('/auth/me')).status()).toBe(200);
    expect(await (await student.api.get('/courses/enrolled')).json()).toEqual([]);
  });
});
