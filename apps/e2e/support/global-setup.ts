import { deleteTestData } from './cleanup';
import { Db } from './db';
import { env } from './env';

/** Fails fast with a clear message if the DB is down, then clears leftovers from a crashed run. */
export default async function globalSetup() {
  const db = new Db();
  try {
    await db.query('SELECT 1');
  } catch (error) {
    throw new Error(
      `Cannot reach the database at ${env.databaseUrl}. Is the Postgres container running?\n${error}`,
    );
  } finally {
    await db.close();
  }

  const removed = await deleteTestData();
  if (removed > 0) console.log(`[setup] removed ${removed} leftover test users`);
}
