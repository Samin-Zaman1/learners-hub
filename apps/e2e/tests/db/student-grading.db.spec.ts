import { test, expect } from '../../support/fixtures';
import { courseWithAssignedTask } from '../../support/flows';

/**
 * LH-1 / TC-07: a 400 alone doesn't prove nothing was written; the code could save first and fail afterwards.
 * This checks the row itself after the rejected request.
 */
test.describe('DB: LH-1 student self-grading', { tag: '@LH-1' }, () => {
  test('TC-07: a rejected self-grade leaves the submission row unchanged', async ({ db, instructor, student }) => {
    const { submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });
    const before = await db.one(`SELECT * FROM "TaskSubmission" WHERE id = $1`, [submissionId]);

    await student.api.patch(`/student/tasks/${submissionId}`, {
      points: 10,
      feedback: 'Perfect',
      gradedBy: student.id,
      gradedAt: new Date().toISOString(),
    });

    const after = await db.one(`SELECT * FROM "TaskSubmission" WHERE id = $1`, [submissionId]);
    expect(after).toEqual(before);
    expect(after).toMatchObject({ status: 'PENDING', points: null, feedback: null, gradedBy: null, gradedAt: null });
  });
});
