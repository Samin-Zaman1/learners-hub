import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

export const env = {
  /** API origin, without the /api prefix */
  apiUrl: process.env.API_URL ?? 'http://localhost:4000',
  webUrl: process.env.WEB_URL ?? 'http://localhost:3000',
  databaseUrl:
    process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/champius',
  /** Must match the API's JWT_SECRET; the API falls back to this value in development */
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-jwt-secret',
  /** Set KEEP_TEST_DATA=1 to skip cleanup and inspect rows after a run */
  keepTestData: process.env.KEEP_TEST_DATA === '1',
};
