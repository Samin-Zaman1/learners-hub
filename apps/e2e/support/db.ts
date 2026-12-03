import { Pool } from 'pg';
import { env } from './env';

/**
 * Direct SQL access for verifying what the API persisted.
 * Prisma keeps model names as table names, so they must be double-quoted: "User", "Enrollment".
 */
export class Db {
  private readonly pool = new Pool({ connectionString: env.databaseUrl, max: 2 });

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await this.pool.query(sql, params);
    return result.rows as T[];
  }

  /** Returns the single matching row; throws if there are zero or several. */
  async one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
    const rows = await this.query<T>(sql, params);
    if (rows.length !== 1) {
      throw new Error(`Expected exactly 1 row, got ${rows.length} for: ${sql}`);
    }
    return rows[0];
  }

  async count(sql: string, params: unknown[] = []): Promise<number> {
    const rows = await this.query<{ count: string }>(sql, params);
    return Number(rows[0].count);
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}
