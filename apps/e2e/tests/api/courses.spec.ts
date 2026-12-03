import { test, expect } from '../../support/fixtures';
import { createActiveCourse, createCourse } from '../../support/flows';
import { INVITATION_CODE_FORMAT, uniqueCourseCode } from '../../support/test-data';

test.describe('Instructor courses: create', () => {
  test('creates a DRAFT course owned by the instructor, with defaults', async ({ instructor }) => {
    const code = uniqueCourseCode();

    const response = await instructor.api.post('/instructor/courses', {
      title: 'Intro to Testing',
      code,
      semester: 'Fall 2026',
    });

    expect(response.status()).toBe(201);
    expect(await response.json()).toMatchObject({
      id: expect.any(String),
      title: 'Intro to Testing',
      code,
      semester: 'Fall 2026',
      instructorId: instructor.id,
      status: 'DRAFT',
      credits: 3,
      color: '#667eea',
      level: 'Beginner',
      invitationCode: null,
      _count: { Enrollment: 0, Task: 0, Announcement: 0 },
    });
  });

  test('rejects a duplicate course code', async ({ instructor, createUser }) => {
    const course = await createCourse(instructor);
    const otherInstructor = await createUser('INSTRUCTOR');

    const response = await otherInstructor.api.post('/instructor/courses', {
      title: 'Copycat',
      code: course.code,
      semester: 'Fall 2026',
    });

    expect(response.status()).toBe(400);
    expect((await response.json()).message).toBe('Course code already exists');
  });

  test('a student cannot create a course', async ({ student }) => {
    const response = await student.api.post('/instructor/courses', {
      title: 'Not allowed',
      code: uniqueCourseCode(),
      semester: 'Fall 2026',
    });

    expect(response.status()).toBe(403);
    expect((await response.json()).message).toBe('Access denied. Instructor role required.');
  });
});

test.describe('Instructor courses: ownership', () => {
  test('the course list only contains the instructor\'s own courses', async ({ instructor, createUser }) => {
    const mine = await createCourse(instructor, { title: 'Mine' });
    const otherInstructor = await createUser('INSTRUCTOR');
    const theirs = await createCourse(otherInstructor, { title: 'Theirs' });

    const response = await instructor.api.get('/instructor/courses');

    expect(response.status()).toBe(200);
    const ids = (await response.json()).map((c: { id: string }) => c.id);
    expect(ids).toContain(mine.id);
    expect(ids).not.toContain(theirs.id);
  });

  test('another instructor cannot read, edit or delete the course', async ({ instructor, createUser }) => {
    const course = await createCourse(instructor);
    const intruder = await createUser('INSTRUCTOR', 'intruder');

    const read = await intruder.api.get(`/instructor/courses/${course.id}`);
    const edit = await intruder.api.patch(`/instructor/courses/${course.id}`, { title: 'Hacked' });
    const remove = await intruder.api.delete(`/instructor/courses/${course.id}`);

    for (const response of [read, edit, remove]) {
      expect(response.status()).toBe(403);
      expect((await response.json()).message).toBe('Access denied to this course');
    }
    const unchanged = await (await instructor.api.get(`/instructor/courses/${course.id}`)).json();
    expect(unchanged.title).toBe(course.title);
  });

  test('an unknown course id returns 404', async ({ instructor }) => {
    const response = await instructor.api.get('/instructor/courses/00000000-0000-0000-0000-000000000000');

    expect(response.status()).toBe(404);
    expect((await response.json()).message).toBe('Course not found');
  });
});

test.describe('Instructor courses: update and delete', () => {
  test('updates the editable fields', async ({ instructor }) => {
    const course = await createCourse(instructor);

    const response = await instructor.api.patch(`/instructor/courses/${course.id}`, {
      title: 'Renamed Course',
      credits: 4,
      description: 'Now with a description',
    });

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      id: course.id,
      title: 'Renamed Course',
      credits: 4,
      description: 'Now with a description',
      code: course.code,
    });
  });

  test('deletes a course, after which it is gone', async ({ instructor }) => {
    const course = await createCourse(instructor);

    const response = await instructor.api.delete(`/instructor/courses/${course.id}`);

    expect(response.status()).toBe(204);
    expect((await instructor.api.get(`/instructor/courses/${course.id}`)).status()).toBe(404);
  });
});

test.describe('Instructor courses: publishing', () => {
  test('publish moves DRAFT to ACTIVE and cannot be repeated', async ({ instructor }) => {
    const course = await createCourse(instructor);

    const first = await instructor.api.post(`/instructor/courses/${course.id}/publish`);
    const second = await instructor.api.post(`/instructor/courses/${course.id}/publish`);

    expect(first.status()).toBe(200);
    expect((await first.json()).status).toBe('ACTIVE');
    expect(second.status()).toBe(400);
    expect((await second.json()).message).toBe('Course is already published');
  });

  test('unpublish moves ACTIVE back to DRAFT and rejects a DRAFT course', async ({ instructor }) => {
    const course = await createCourse(instructor);
    await instructor.api.post(`/instructor/courses/${course.id}/publish`);

    const first = await instructor.api.post(`/instructor/courses/${course.id}/unpublish`);
    const second = await instructor.api.post(`/instructor/courses/${course.id}/unpublish`);

    expect(first.status()).toBe(200);
    expect((await first.json()).status).toBe('DRAFT');
    expect(second.status()).toBe(400);
    expect((await second.json()).message).toBe('Course is not published');
  });
});

test.describe('Instructor courses: invitation codes', () => {
  test('generates an XXXX-XXXX code and activates the course', async ({ instructor }) => {
    const course = await createCourse(instructor, { title: 'Code Course' });

    const response = await instructor.api.post(`/instructor/courses/${course.id}/generate-code`);

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body).toEqual({
      invitationCode: expect.stringMatching(INVITATION_CODE_FORMAT),
      courseId: course.id,
      courseTitle: 'Code Course',
    });

    const stored = await (await instructor.api.get(`/instructor/courses/${course.id}/invitation-code`)).json();
    expect(stored).toMatchObject({ invitationCode: body.invitationCode, status: 'ACTIVE' });
  });

  test('regenerating replaces the old code', async ({ instructor }) => {
    const { course, invitationCode: oldCode } = await createActiveCourse(instructor);

    const response = await instructor.api.post(`/instructor/courses/${course.id}/generate-code`);
    const { invitationCode: newCode } = await response.json();

    expect(newCode).not.toBe(oldCode);
    expect((await instructor.api.get(`/courses/preview/${oldCode}`)).status()).toBe(404);
  });

  test('reading the code before one exists returns 404', async ({ instructor }) => {
    const course = await createCourse(instructor);

    const response = await instructor.api.get(`/instructor/courses/${course.id}/invitation-code`);

    expect(response.status()).toBe(404);
    expect((await response.json()).message).toBe('No invitation code generated for this course');
  });

  test('another instructor cannot generate a code for the course', async ({ instructor, createUser }) => {
    const course = await createCourse(instructor);
    const intruder = await createUser('INSTRUCTOR', 'intruder');

    const response = await intruder.api.post(`/instructor/courses/${course.id}/generate-code`);

    expect(response.status()).toBe(403);
    expect((await response.json()).message).toBe('You can only generate codes for your own courses');
  });
});

test.describe('Instructor dashboard stats', () => {
  test('counts the instructor\'s courses, students and tasks', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await createCourse(instructor);
    await student.api.post('/courses/enroll', { invitationCode });
    await instructor.api.post(`/instructor/courses/${course.id}/tasks`, {
      title: 'Counted task',
      dueDate: new Date(Date.now() + 86_400_000).toISOString(),
      type: 'assignment',
    });

    const response = await instructor.api.get('/instructor/stats');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      totalCourses: 2,
      totalStudents: 1,
      activeAssignments: 1,
      totalAnnouncements: 0,
    });
  });
});
