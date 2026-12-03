import { test, expect } from '../../support/fixtures';
import { createActiveCourse, enroll } from '../../support/flows';

test.describe('Course preview by invitation code', () => {
  const badFormats = ['abc', 'ABCD1234', 'ABCD-123', 'abcd-efgh', 'ABC0-DEFG', 'ABCD-EFG1'];

  for (const code of badFormats) {
    test(`rejects the badly formatted code "${code}"`, async ({ student }) => {
      const response = await student.api.get(`/courses/preview/${code}`);

      expect(response.status()).toBe(400);
      expect((await response.json()).message).toBe('Invalid invitation code format');
    });
  }

  test('returns 404 for a well-formed code that does not exist', async ({ student }) => {
    const response = await student.api.get('/courses/preview/ZZZZ-ZZZZ');

    expect(response.status()).toBe(404);
    expect((await response.json()).message).toBe('Course not found with this invitation code');
  });

  test('refuses to preview a course that was unpublished', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await instructor.api.post(`/instructor/courses/${course.id}/unpublish`);

    const response = await student.api.get(`/courses/preview/${invitationCode}`);

    expect(response.status()).toBe(400);
    expect((await response.json()).message).toBe('This course is not published yet');
  });

  test('shows only the public course details', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor, {
      title: 'Preview Me',
      description: 'A course to preview',
      credits: 4,
    });

    const response = await student.api.get(`/courses/preview/${invitationCode}`);

    expect(response.status()).toBe(200);
    // toEqual (not toMatchObject) so an extra field such as instructorId or invitationCode fails the test
    expect(await response.json()).toEqual({
      id: course.id,
      title: 'Preview Me',
      code: course.code,
      description: 'A course to preview',
      instructor: instructor.email,
      color: '#667eea',
      credits: 4,
      semester: 'Fall 2026',
      level: 'Beginner',
      enrollmentCount: 0,
      materialCount: 0,
    });
  });
});

test.describe('Enrolling with an invitation code', () => {
  test('enrolls the student and shows the course in their list', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor, { title: 'Join Me' });

    const response = await student.api.post('/courses/enroll', { invitationCode });

    expect(response.status()).toBe(201);
    expect(await response.json()).toEqual({
      message: 'Enrolled successfully',
      enrollment: {
        id: expect.any(String),
        course: { id: course.id, title: 'Join Me', code: course.code },
        enrolledAt: expect.any(String),
      },
    });

    const enrolled = await (await student.api.get('/courses/enrolled')).json();
    expect(enrolled).toHaveLength(1);
    expect(enrolled[0]).toMatchObject({ id: course.id, title: 'Join Me', enrollmentStatus: 'ACTIVE' });
  });

  test('cannot enroll twice in the same course', async ({ instructor, student }) => {
    const { invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    const response = await student.api.post('/courses/enroll', { invitationCode });

    expect(response.status()).toBe(400);
    expect((await response.json()).message).toBe('You are already enrolled in this course');
  });

  test('the enrollment count in the preview goes up', async ({ instructor, student, createUser }) => {
    const { invitationCode } = await createActiveCourse(instructor);
    const secondStudent = await createUser('STUDENT');
    await enroll(student, invitationCode);
    await enroll(secondStudent, invitationCode);

    const preview = await (await student.api.get(`/courses/preview/${invitationCode}`)).json();

    expect(preview.enrollmentCount).toBe(2);
  });

  test('the instructor sees the student in the course roster', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    const response = await instructor.api.get(`/instructor/courses/${course.id}/students`);

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([
      {
        id: expect.any(String),
        student: expect.objectContaining({ id: student.id, email: student.email }),
        enrolledAt: expect.any(String),
        status: 'ACTIVE',
      },
    ]);
  });
});

test.describe('Course details for students', () => {
  test('an enrolled student can open the course', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    const response = await student.api.get(`/courses/${course.id}`);

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ id: course.id, enrollmentStatus: 'ACTIVE' });
  });

  test('a student who is not enrolled is refused', async ({ instructor, student }) => {
    const { course } = await createActiveCourse(instructor);

    const response = await student.api.get(`/courses/${course.id}`);

    expect(response.status()).toBe(403);
    expect((await response.json()).message).toBe('You must be enrolled to view course details');
  });
});

test.describe('Leaving a course', () => {
  test('unenrolling hides the course and a second unenroll is rejected', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    const first = await student.api.delete(`/courses/${course.id}/unenroll`);
    const second = await student.api.delete(`/courses/${course.id}/unenroll`);

    expect(first.status()).toBe(204);
    expect(await (await student.api.get('/courses/enrolled')).json()).toEqual([]);
    expect(second.status()).toBe(404);
    expect((await second.json()).message).toBe('You are not enrolled in this course');
  });

  test('a dropped student can re-enroll with the same code', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);
    await student.api.delete(`/courses/${course.id}/unenroll`);

    const response = await student.api.post('/courses/enroll', { invitationCode });

    expect(response.status()).toBe(201);
    expect(await response.json()).toEqual({ message: 'Re-enrolled successfully', courseId: course.id });
  });

  test('the instructor can remove a student from the roster', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);

    const response = await instructor.api.delete(`/instructor/courses/${course.id}/students/${student.id}`);

    expect(response.status()).toBe(204);
    expect(await (await instructor.api.get(`/instructor/courses/${course.id}/students`)).json()).toEqual([]);
  });
});
