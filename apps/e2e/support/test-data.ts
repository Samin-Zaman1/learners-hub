/**
 * Every record a test creates is tagged so cleanup can find it,
 * and is unique so tests can run in parallel without colliding.
 */
export const TEST_EMAIL_DOMAIN = 'learnershub.test';
export const TEST_EMAIL_PATTERN = `e2e.%@${TEST_EMAIL_DOMAIN}`;
export const DEFAULT_PASSWORD = 'Passw0rd!';

const runId = Date.now().toString(36);
let counter = 0;

export function uid(): string {
  const worker = process.env.TEST_WORKER_INDEX ?? '0';
  return `${runId}${worker}${(counter++).toString(36)}`;
}

export function uniqueEmail(label: string): string {
  return `e2e.${label}.${uid()}@${TEST_EMAIL_DOMAIN}`;
}

export function uniqueCourseCode(): string {
  return `E2E-${uid()}`.toUpperCase();
}

/** ISO date `days` from now (negative for the past). */
export function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

/** Matches the API's XXXX-XXXX invitation code alphabet (no 0, O, 1, I). */
export const INVITATION_CODE_FORMAT = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
