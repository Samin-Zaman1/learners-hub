import { expect, test } from '@playwright/test';
import { ApiClient } from './api-client';
import { DEFAULT_PASSWORD, uniqueCourseCode, uniqueEmail, daysFromNow } from './test-data';

/**
 * Reusable business steps, done through the API.
 * Tests use these for setup ("Arrange") so each test only spells out what it actually checks.
 * Each one is wrapped in test.step so it shows up as a named step in the HTML report.
 */

export type Role = 'STUDENT' | 'INSTRUCTOR';

export interface TestUser {
  id: string;
  email: string;
  password: string;
  role: Role;
  token: string;
  /** API client already authenticated as this user */
  api: ApiClient;
}

export interface CourseInput {
  title?: string;
  code?: string;
  description?: string;
  semester?: string;
  credits?: number;
  color?: string;
}

export interface TaskInput {
  title?: string;
  description?: string;
  dueDate?: string;
  type?: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';
  maxPoints?: number;
}

export async function createUser(anon: ApiClient, role: Role, label?: string): Promise<TestUser> {
  return test.step(`create ${role.toLowerCase()} account`, async () => {
    const email = uniqueEmail(label ?? role.toLowerCase());
    const password = DEFAULT_PASSWORD;

    const signup = await anon.post('/auth/signup', { email, password, role });
    expect(signup.status(), await signup.text()).toBe(201);

    const login = await anon.post('/auth/login', { email, password });
    expect(login.status(), await login.text()).toBe(201);
    const { token } = await login.json();

    const api = anon.withToken(token);
    const me = await (await api.get('/auth/me')).json();

    return { id: me.user.id, email, password, role, token, api };
  });
}

export async function createCourse(instructor: TestUser, input: CourseInput = {}) {
  return test.step('instructor creates a course', async () => {
    const response = await instructor.api.post('/instructor/courses', {
      title: 'E2E Course',
      code: uniqueCourseCode(),
      semester: 'Fall 2026',
      ...input,
    });
    expect(response.status(), await response.text()).toBe(201);
    return response.json();
  });
}

/** Creates a course and generates an invitation code, which also makes it ACTIVE. */
export async function createActiveCourse(instructor: TestUser, input: CourseInput = {}) {
  const course = await createCourse(instructor, input);
  return test.step('instructor generates an invitation code', async () => {
    const response = await instructor.api.post(`/instructor/courses/${course.id}/generate-code`);
    expect(response.status(), await response.text()).toBe(201);
    const { invitationCode } = await response.json();
    return { course, invitationCode: invitationCode as string };
  });
}

export async function enroll(student: TestUser, invitationCode: string) {
  return test.step('student enrolls with the invitation code', async () => {
    const response = await student.api.post('/courses/enroll', { invitationCode });
    expect(response.status(), await response.text()).toBe(201);
    return response.json();
  });
}

export async function createTask(instructor: TestUser, courseId: string, input: TaskInput = {}) {
  return test.step('instructor creates a task', async () => {
    const response = await instructor.api.post(`/instructor/courses/${courseId}/tasks`, {
      title: 'E2E Task',
      description: 'Created by the automation suite',
      dueDate: daysFromNow(7),
      type: 'assignment',
      maxPoints: 10,
      ...input,
    });
    expect(response.status(), await response.text()).toBe(201);
    return response.json();
  });
}

/** The student's submission id for a task (tasks auto-create one per enrolled student). */
export async function getSubmissionId(student: TestUser, taskId: string): Promise<string> {
  return test.step('student looks up their submission', async () => {
    const response = await student.api.get('/student/tasks');
    expect(response.status()).toBe(200);
    const tasks: Array<{ id: string; taskId: string }> = await response.json();
    const match = tasks.find((t) => t.taskId === taskId);
    expect(match, `no submission for task ${taskId}`).toBeDefined();
    return match!.id;
  });
}

/** Instructor with an active course, one enrolled student, and one task assigned to them. */
export async function courseWithAssignedTask(
  instructor: TestUser,
  student: TestUser,
  task: TaskInput = {},
) {
  const { course, invitationCode } = await createActiveCourse(instructor);
  await enroll(student, invitationCode);
  const created = await createTask(instructor, course.id, task);
  const submissionId = await getSubmissionId(student, created.task.id);
  return { course, invitationCode, task: created.task, submissionId };
}
