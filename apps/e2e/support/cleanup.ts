import { Db } from './db';
import { TEST_EMAIL_PATTERN } from './test-data';

/**
 * Deletes every user the suite created. Their courses, enrollments, tasks,
 * submissions and activities go with them through ON DELETE CASCADE.
 */
export async function deleteTestData(): Promise<number> {
  const db = new Db();
  try {
    const rows = await db.query(`DELETE FROM "User" WHERE email LIKE $1 RETURNING id`, [
      TEST_EMAIL_PATTERN,
    ]);
    return rows.length;
  } finally {
    await db.close();
  }
}
