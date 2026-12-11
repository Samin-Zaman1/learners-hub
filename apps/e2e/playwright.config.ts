import { defineConfig, devices } from '@playwright/test';
import { env } from './support/env';

/**
 * Three layers, one runner:
 *   api - HTTP contract tests against the NestJS API (no browser)
 *   db  - drive the API, then verify what was persisted with SQL
 *   ui  - end-to-end flows in a real browser against the Next.js app
 *
 * Run one layer with: npx playwright test --project=api
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],

  globalSetup: './support/global-setup.ts',
  globalTeardown: './support/global-teardown.ts',

  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    { name: 'api', testDir: './tests/api' },
    { name: 'db', testDir: './tests/db' },
    {
      name: 'ui',
      testDir: './tests/ui',
      use: { ...devices['Desktop Chrome'], baseURL: env.webUrl },
    },
  ],

  // Starts the API and web app if they are not already running.
  webServer: [
    {
      command: 'npm run start:dev',
      cwd: '../api',
      url: `${env.apiUrl}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'npm run dev',
      cwd: '../web',
      url: env.webUrl,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
