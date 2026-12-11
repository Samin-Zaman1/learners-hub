import { deleteTestData } from './cleanup';
import { env } from './env';

export default async function globalTeardown() {
  if (env.keepTestData) {
    console.log('[teardown] KEEP_TEST_DATA=1, leaving test data in place');
    return;
  }
  const removed = await deleteTestData();
  console.log(`[teardown] removed ${removed} test users (and their data)`);
}
