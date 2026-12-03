import { test, expect } from '../../support/fixtures';
import { createActiveCourse, createCourse, enroll } from '../../support/flows';
import { INVITATION_CODE_FORMAT } from '../../support/test-data';

type EnrollmentRow = { id: string; status: string; progress: number; enrolledAt: Date };

test.describe('DB: courses and enrollments', () => {
  test('a new course is stored as a DRAFT with no invitation code', async ({ db, instructor }) => {
    const course = await createCourse(instructor);

    const row = await db.one(
      `SELECT status, "isPublished", "invitationCode", "instructorId" FROM "Course" WHERE id = $1`,
      [course.id],
    );

    expect(row).toEqual({ status: 'DRAFT', isPublished: false, invitationCode: null, instructorId: instructor.id });
  });

  test('generating a code stores it on the course and sets it ACTIVE', async ({ db, instructor }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);

    const row = await db.one<{ invitationCode: string; status: string }>(
      `SELECT "invitationCode", status FROM "Course" WHERE id = $1`,
      [course.id],
    );

    expect(row).toEqual({ invitationCode, status: 'ACTIVE' });
    expect(row.invitationCode).toMatch(INVITATION_CODE_FORMAT);
  });

  test('enrolling creates exactly one ACTIVE enrollment at 0% progress', async ({ db, instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    const rows = await db.query<EnrollmentRow>(
      `SELECT status, progress FROM "Enrollment" WHERE "userId" = $1 AND "courseId" = $2`,
      [student.id, course.id],
    );

    expect(rows).toEqual([{ status: 'ACTIVE', progress: 0 }]);
  });

  test('unenrolling is a soft delete: the row stays, marked DROPPED', async ({ db, instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    await student.api.delete(`/courses/${course.id}/unenroll`);

    const row = await db.one<EnrollmentRow>(
      `SELECT status FROM "Enrollment" WHERE "userId" = $1 AND "courseId" = $2`,
      [student.id, course.id],
    );
    expect(row.status).toBe('DROPPED');
  });

  test('re-enrolling reactivates the same row instead of adding one', async ({ db, instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);
    const original = await db.one<EnrollmentRow>(
      `SELECT id, "enrolledAt" FROM "Enrollment" WHERE "userId" = $1 AND "courseId" = $2`,
      [student.id, course.id],
    );
    await student.api.delete(`/courses/${course.id}/unenroll`);

    await enroll(student, invitationCode);

    const rows = await db.query<EnrollmentRow>(
      `SELECT id, status, "enrolledAt" FROM "Enrollment" WHERE "userId" = $1 AND "courseId" = $2`,
      [student.id, course.id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: original.id, status: 'ACTIVE' });
    expect(rows[0].enrolledAt.getTime()).toBeGreaterThan(original.enrolledAt.getTime());
  });

  test('the instructor removing a student hard-deletes the enrollment', async ({ db, instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    await instructor.api.delete(`/instructor/courses/${course.id}/students/${student.id}`);

    const count = await db.count(
      `SELECT count(*) FROM "Enrollment" WHERE "userId" = $1 AND "courseId" = $2`,
      [student.id, course.id],
    );
    expect(count).toBe(0);
  });

  test('the database blocks a duplicate enrollment for the same student and course', async ({ db, instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    const insertDuplicate = db.query(
      `INSERT INTO "Enrollment" (id, "userId", "courseId") VALUES (gen_random_uuid(), $1, $2)`,
      [student.id, course.id],
    );

    await expect(insertDuplicate).rejects.toMatchObject({ code: '23505' });
  });
});
