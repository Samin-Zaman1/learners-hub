import { test as base, Page } from '@playwright/test';
import { ApiClient } from './api-client';
import { Db } from './db';
import { env } from './env';
import { createUser, Role, TestUser } from './flows';

type TestFixtures = {
  /** Unauthenticated API client */
  anon: ApiClient;
  /** Factory for extra users, e.g. a second student */
  createUser: (role: Role, label?: string) => Promise<TestUser>;
  /** A fresh instructor account (created only if the test asks for it) */
  instructor: TestUser;
  /** A fresh student account (created only if the test asks for it) */
  student: TestUser;
  /** Puts a user's session into the browser so UI tests can skip the login form */
  signInAs: (user: TestUser) => Promise<void>;
};

type WorkerFixtures = {
  db: Db;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  anon: async ({ playwright }, use) => {
    const context = await playwright.request.newContext({ baseURL: env.apiUrl });
    await use(new ApiClient(context));
    await context.dispose();
  },

  createUser: async ({ anon }, use) => {
    await use((role, label) => createUser(anon, role, label));
  },

  instructor: async ({ createUser }, use) => {
    await use(await createUser('INSTRUCTOR'));
  },

  student: async ({ createUser }, use) => {
    await use(await createUser('STUDENT'));
  },

  signInAs: async ({ page }, use) => {
    await use((user) => seedSession(page, user));
  },

  db: [
    async ({}, use) => {
      const db = new Db();
      await use(db);
      await db.close();
    },
    { scope: 'worker' },
  ],
});

/** The web app keeps its session in localStorage (see apps/web/src/app/login/page.tsx). */
async function seedSession(page: Page, user: TestUser) {
  await page.addInitScript(
    ({ token, role, email }) => {
      localStorage.setItem('token', token);
      localStorage.setItem('userRole', role);
      localStorage.setItem('userEmail', email);
    },
    { token: user.token, role: user.role, email: user.email },
  );
}

export { expect } from '@playwright/test';
