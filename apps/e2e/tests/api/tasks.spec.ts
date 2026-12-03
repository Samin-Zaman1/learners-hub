import { test, expect } from '../../support/fixtures';
import { courseWithAssignedTask, createActiveCourse, createTask, enroll } from '../../support/flows';
import { daysFromNow } from '../../support/test-data';

test.describe('Tasks: assigning work', () => {
  test('creating a task assigns it to every enrolled student', async ({ instructor, student, createUser }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);
    await enroll(await createUser('STUDENT'), invitationCode);

    const response = await instructor.api.post(`/instructor/courses/${course.id}/tasks`, {
      title: 'Essay 1',
      dueDate: daysFromNow(7),
      type: 'assignment',
      priority: 'HIGH',
      maxPoints: 20,
    });

    expect(response.status()).toBe(201);
    expect(await response.json()).toMatchObject({
      task: { title: 'Essay 1', priority: 'HIGH', maxPoints: 20, courseId: course.id, createdBy: instructor.id },
      submissionsCreated: 2,
      message: 'Task created and assigned to 2 students',
    });
  });

  test('a task in a course with no students assigns nobody', async ({ instructor }) => {
    const { course } = await createActiveCourse(instructor);

    const created = await createTask(instructor, course.id);

    expect(created.submissionsCreated).toBe(0);
  });

  test('priority defaults to MEDIUM', async ({ instructor }) => {
    const { course } = await createActiveCourse(instructor);

    const created = await createTask(instructor, course.id, { priority: undefined });

    expect(created.task.priority).toBe('MEDIUM');
  });

  test('another instructor cannot add tasks to the course', async ({ instructor, createUser }) => {
    const { course } = await createActiveCourse(instructor);
    const intruder = await createUser('INSTRUCTOR', 'intruder');

    const response = await intruder.api.post(`/instructor/courses/${course.id}/tasks`, {
      title: 'Sneaky',
      dueDate: daysFromNow(1),
      type: 'assignment',
    });

    expect(response.status()).toBe(403);
    expect((await response.json()).message).toBe('You do not own this course');
  });
});

test.describe('Tasks: student view', () => {
  test('the student sees the task with its course', async ({ instructor, student }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student, {
      title: 'Read chapter 3',
    });

    const response = await student.api.get('/student/tasks');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([
      expect.objectContaining({
        id: submissionId,
        taskId: task.id,
        title: 'Read chapter 3',
        status: 'PENDING',
        points: null,
        course: { id: course.id, title: course.title, code: course.code, color: course.color },
      }),
    ]);
  });

  test('a student who is not enrolled does not see the task', async ({ instructor, student, createUser }) => {
    await courseWithAssignedTask(instructor, student);
    const outsider = await createUser('STUDENT', 'outsider');

    const response = await outsider.api.get('/student/tasks');

    expect(await response.json()).toEqual([]);
  });
});

test.describe('Tasks: student progress', () => {
  test('saves progress on an in-progress task', async ({ instructor, student }) => {
    const { submissionId } = await courseWithAssignedTask(instructor, student);

    const response = await student.api.patch(`/student/tasks/${submissionId}`, {
      status: 'IN_PROGRESS',
      progress: 50,
    });

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      message: 'Submission updated',
      submission: { id: submissionId, status: 'IN_PROGRESS', progress: 50, submittedAt: null },
    });
  });

  for (const progress of [-1, 101, 150]) {
    test(`rejects progress ${progress}`, async ({ instructor, student }) => {
      const { submissionId } = await courseWithAssignedTask(instructor, student);

      const response = await student.api.patch(`/student/tasks/${submissionId}`, { progress });

      expect(response.status()).toBe(400);
      expect((await response.json()).message).toBe('Progress must be between 0 and 100');
    });
  }

  test('rejects a non-integer progress with a 400, not a database error', async ({ instructor, student }) => {
    const { submissionId } = await courseWithAssignedTask(instructor, student);

    const response = await student.api.patch(`/student/tasks/${submissionId}`, { progress: 50.5 });

    expect(response.status()).toBe(400);
    expect((await response.json()).message).toContain('progress must be an integer number');
  });

  test('completing a task sets progress to 100 and records when', async ({ instructor, student }) => {
    const { submissionId } = await courseWithAssignedTask(instructor, student);

    const response = await student.api.patch(`/student/tasks/${submissionId}`, {
      status: 'COMPLETED',
      progress: 10,
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.message).toBe('Task submitted successfully');
    expect(body.submission).toMatchObject({ status: 'COMPLETED', progress: 100 });
    expect(Date.parse(body.submission.submittedAt)).toBeGreaterThan(Date.now() - 60_000);
  });

  test('a student cannot touch another student\'s submission', async ({ instructor, student, createUser }) => {
    const { submissionId } = await courseWithAssignedTask(instructor, student);
    const classmate = await createUser('STUDENT', 'classmate');

    const read = await classmate.api.get(`/student/tasks/${submissionId}`);
    const write = await classmate.api.patch(`/student/tasks/${submissionId}`, { status: 'COMPLETED' });

    for (const response of [read, write]) {
      expect(response.status()).toBe(403);
    }
    expect((await write.json()).message).toBe('You do not have access to this submission');
  });

  test('an unknown submission returns 404', async ({ student }) => {
    const response = await student.api.patch('/student/tasks/00000000-0000-0000-0000-000000000000', {
      progress: 10,
    });

    expect(response.status()).toBe(404);
    expect((await response.json()).message).toBe('Submission not found');
  });
});

test.describe('Tasks: grading', () => {
  test('the instructor grades a submission and the student sees the result', async ({ instructor, student }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });
    await student.api.patch(`/student/tasks/${submissionId}`, { status: 'COMPLETED' });

    const response = await instructor.api.patch(
      `/instructor/courses/${course.id}/tasks/${task.id}/submissions/${submissionId}`,
      { points: 8, feedback: 'Good work' },
    );

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      message: 'Submission graded successfully',
      submission: { status: 'GRADED', points: 8, feedback: 'Good work', gradedBy: instructor.id },
    });

    const [studentView] = await (await student.api.get('/student/tasks')).json();
    expect(studentView).toMatchObject({ status: 'GRADED', points: 8, feedback: 'Good work' });
  });

  test('points above the task maximum are rejected', async ({ instructor, student }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student, { maxPoints: 10 });

    const response = await instructor.api.patch(
      `/instructor/courses/${course.id}/tasks/${task.id}/submissions/${submissionId}`,
      { points: 11 },
    );

    expect(response.status()).toBe(400);
    expect((await response.json()).message).toBe('Points (11) cannot exceed max points (10)');
  });

  test('another instructor cannot grade the submission', async ({ instructor, student, createUser }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student);
    const intruder = await createUser('INSTRUCTOR', 'intruder');

    const response = await intruder.api.patch(
      `/instructor/courses/${course.id}/tasks/${task.id}/submissions/${submissionId}`,
      { points: 10 },
    );

    expect(response.status()).toBe(403);
    expect((await response.json()).message).toBe('You do not own this course');
  });

  test('a student cannot use the instructor grading endpoint', async ({ instructor, student }) => {
    const { course, task, submissionId } = await courseWithAssignedTask(instructor, student);

    const response = await student.api.patch(
      `/instructor/courses/${course.id}/tasks/${task.id}/submissions/${submissionId}`,
      { points: 10 },
    );

    expect(response.status()).toBe(403);
  });
});

test.describe('Tasks: student statistics', () => {
  test('counts pending, in-progress, completed and overdue tasks', async ({ instructor, student }) => {
    const { course, invitationCode } = await createActiveCourse(instructor);
    await enroll(student, invitationCode);
    await createTask(instructor, course.id, { title: 'Pending' });
    await createTask(instructor, course.id, { title: 'Overdue', dueDate: daysFromNow(-2) });
    const inProgress = await createTask(instructor, course.id, { title: 'In progress' });
    const done = await createTask(instructor, course.id, { title: 'Done' });

    const tasks: Array<{ id: string; taskId: string }> = await (await student.api.get('/student/tasks')).json();
    const submissionFor = (taskId: string) => tasks.find((t) => t.taskId === taskId)!.id;
    await student.api.patch(`/student/tasks/${submissionFor(inProgress.task.id)}`, { status: 'IN_PROGRESS', progress: 30 });
    await student.api.patch(`/student/tasks/${submissionFor(done.task.id)}`, { status: 'COMPLETED' });

    const response = await student.api.get('/student/tasks/statistics');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      totalTasks: 4,
      pendingTasks: 2,
      inProgressTasks: 1,
      completedTasks: 1,
      gradedTasks: 0,
      overdueTasks: 1,
      completionRate: 25,
      averageGrade: null,
    });
  });
});
