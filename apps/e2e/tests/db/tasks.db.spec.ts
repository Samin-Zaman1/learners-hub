import { test, expect } from '../../support/fixtures';
import { courseWithAssignedTask, createActiveCourse, createTask, enroll } from '../../support/flows';

type SubmissionRow = {
  studentId: string;
  status: string;
  progress: number;
  points: number | null;
  feedback: string | null;
  submittedAt: Date | null;
  gradedBy: string | null;
  gradedAt: Date | null;
};

test.describe('DB: tasks and submissions', () => {
  test('creating a task writes one PENDING submission per enrolled student', async ({ db, instructor, student, createUser }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    const classmate = await createUser('STUDENT', 'classmate');
    await enroll(student, invitationCode);
    await enroll(classmate, invitationCode);

    const { task } = await createTask(instructor, course.id);

    const rows = await db.query<SubmissionRow>(
      `SELECT "studentId", status, progress FROM "TaskSubmission" WHERE "taskId" = $1 ORDER BY "studentId"`,
      [task.id],
    );
    const expected = [student.id, classmate.id].sort().map((studentId) => ({ studentId, status: 'PENDING', progress: 0 }));
    expect(rows).toEqual(expected);
  });

  test('a student who enrolls after the task was created gets no submission', async ({ db, instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    const { task } = await createTask(instructor, course.id);

    await enroll(student, invitationCode);

    const count = await db.count(`SELECT count(*) FROM "TaskSubmission" WHERE "taskId" = $1`, [task.id]);
    expect(count).toBe(0);
  });

  test('submitting stores progress 100, a timestamp, and a SUBMISSION activity', async ({ db, instructor, student }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student, { title: 'Lab 1' });

    await student.api.patch(`/student/tasks/${submissionId}`, { status: 'COMPLETED' });

    const submission = await db.one<SubmissionRow>(
      `SELECT status, progress, "submittedAt" FROM "TaskSubmission" WHERE id = $1`,
      [submissionId],
    );
    expect(submission).toMatchObject({ status: 'COMPLETED', progress: 100 });
    expect(submission.submittedAt).toBeInstanceOf(Date);

    const activity = await db.one(
      `SELECT type, title, "courseId" FROM "Activity" WHERE "userId" = $1`,
      [student.id],
    );
    expect(activity).toEqual({ type: 'SUBMISSION', title: `Submitted: ${task.title}`, courseId: course.id });
  });

  test('grading records who graded and when, and notifies the student', async ({ db, instructor, student }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });

    await instructor.api.patch(
      `/instructor/courses/${course.id}/tasks/${task.id}/submissions/${submissionId}`,
      { points: 7, feedback: 'Check question 2' },
    );

    const submission = await db.one<SubmissionRow>(
      `SELECT status, points, feedback, "gradedBy", "gradedAt" FROM "TaskSubmission" WHERE id = $1`,
      [submissionId],
    );
    expect(submission).toMatchObject({
      status: 'GRADED',
      points: 7,
      feedback: 'Check question 2',
      gradedBy: instructor.id,
    });
    expect(submission.gradedAt).toBeInstanceOf(Date);

    const activity = await db.one(
      `SELECT type, description FROM "Activity" WHERE "userId" = $1 AND type = 'GRADE'`,
      [student.id],
    );
    expect(activity).toEqual({ type: 'GRADE', description: 'Received 7 points' });
  });

  test('a rejected grade leaves the submission untouched', async ({ db, instructor, student }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });

    await instructor.api.patch(
      `/instructor/courses/${course.id}/tasks/${task.id}/submissions/${submissionId}`,
      { points: 50 },
    );

    const submission = await db.one<SubmissionRow>(
      `SELECT status, points, "gradedBy" FROM "TaskSubmission" WHERE id = $1`,
      [submissionId],
    );
    expect(submission).toEqual({ status: 'PENDING', points: null, gradedBy: null });
  });
});
