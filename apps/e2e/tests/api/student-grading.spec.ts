import { test, expect } from '../../support/fixtures';
import { courseWithAssignedTask } from '../../support/flows';

/**
 * LH-1: students must not be able to change their own grade (GitHub issue #3).
 * PATCH /student/tasks/:id accepts only progress and status; grading fields are rejected.
 *
 * Already covered in tasks.spec.ts, so not repeated here:
 *   TC-01 progress update works, TC-02 completing works, TC-08 student gets 403 on the grading endpoint.
 * The database side (TC-07) is in tests/db/student-grading.db.spec.ts.
 */
test.describe('LH-1: students cannot grade themselves', { tag: '@LH-1' }, () => {
  // TC-03, TC-04, TC-05 (+ gradedAt): one forbidden field per test, so a failure names the leaking field
  const forbiddenFields: Array<{ tc: string; field: string; value: (studentId: string) => unknown }> = [
    { tc: 'TC-03', field: 'points', value: () => 10 },
    { tc: 'TC-04', field: 'feedback', value: () => 'Great work' },
    { tc: 'TC-05', field: 'gradedBy', value: (studentId) => studentId },
    { tc: 'TC-05b', field: 'gradedAt', value: () => new Date().toISOString() },
  ];

  for (const { tc, field, value } of forbiddenFields) {
    test(`${tc}: rejects "${field}" with a 400 that names the field`, async ({ instructor, student }) => {
      const { submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });

      const response = await student.api.patch(`/student/tasks/${submissionId}`, { [field]: value(student.id) });

      expect(response.status()).toBe(400);
      expect((await response.json()).message).toContain(`property ${field} should not exist`);
    });
  }

  test('TC-06: an allowed field next to a forbidden one rejects the whole request', async ({ instructor, student }) => {
    const { submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });
    const before = await (await student.api.get(`/student/tasks/${submissionId}`)).json();

    const response = await student.api.patch(`/student/tasks/${submissionId}`, { progress: 30, points: 10 });

    expect(response.status()).toBe(400);
    // No student endpoint returns progress, so prove "nothing was saved" with updatedAt, which changes on any write
    const after = await (await student.api.get(`/student/tasks/${submissionId}`)).json();
    expect(after).toMatchObject({ points: null, updatedAt: before.updatedAt });
  });
});
