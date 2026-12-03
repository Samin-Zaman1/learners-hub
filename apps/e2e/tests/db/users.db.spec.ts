import { test, expect } from '../../support/fixtures';
import { DEFAULT_PASSWORD, uniqueEmail } from '../../support/test-data';

type UserRow = { id: string; email: string; role: string; verified: boolean; passwordHash: string };

test.describe('DB: users', () => {
  test('signup stores a bcrypt hash, never the plain password', async ({ anon, db }) => {
    const email = uniqueEmail('hash');
    await anon.post('/auth/signup', { email, password: DEFAULT_PASSWORD, role: 'STUDENT' });

    const user = await db.one<UserRow>(
      `SELECT email, role, verified, "passwordHash" FROM "User" WHERE email = $1`,
      [email],
    );

    expect(user).toMatchObject({ email, role: 'STUDENT', verified: true });
    expect(user.passwordHash).not.toContain(DEFAULT_PASSWORD);
    expect(user.passwordHash).toMatch(/^\$2[aby]\$10\$.{53}$/);
  });

  test('a failed duplicate signup does not create a second row', async ({ anon, db, student }) => {
    await anon.post('/auth/signup', { email: student.email, password: 'other', role: 'INSTRUCTOR' });

    const rows = await db.query<UserRow>(`SELECT role FROM "User" WHERE email = $1`, [student.email]);

    expect(rows).toEqual([{ role: 'STUDENT' }]);
  });

  test('the database itself enforces unique emails', async ({ db, student }) => {
    const insertDuplicate = db.query(
      `INSERT INTO "User" (id, email, "passwordHash") VALUES (gen_random_uuid(), $1, 'x')`,
      [student.email],
    );

    // 23505 = unique_violation
    await expect(insertDuplicate).rejects.toMatchObject({ code: '23505' });
  });

  test('the id returned by /auth/me is the primary key in the database', async ({ db, instructor }) => {
    const user = await db.one<UserRow>(`SELECT id, role FROM "User" WHERE email = $1`, [instructor.email]);

    expect(user).toEqual({ id: instructor.id, role: 'INSTRUCTOR' });
  });
});
