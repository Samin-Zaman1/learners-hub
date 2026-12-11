import { test, expect } from '../../support/fixtures';
import { DEFAULT_PASSWORD, uniqueEmail } from '../../support/test-data';

test.describe('Auth API: signup', () => {
  for (const role of ['STUDENT', 'INSTRUCTOR'] as const) {
    test(`signs up a new ${role.toLowerCase()}`, async ({ anon }) => {
      const email = uniqueEmail(`signup-${role.toLowerCase()}`);

      const response = await anon.post('/auth/signup', { email, password: DEFAULT_PASSWORD, role });

      expect(response.status()).toBe(201);
      expect(await response.json()).toEqual({
        ok: true,
        email,
        role,
        message: 'Account created successfully',
      });
    });
  }

  test('rejects an email that is already registered', async ({ anon, student }) => {
    const response = await anon.post('/auth/signup', {
      email: student.email,
      password: DEFAULT_PASSWORD,
      role: 'STUDENT',
    });

    expect(response.status()).toBe(409);
    expect((await response.json()).message).toBe('Email already in use');
  });
});

test.describe('Auth API: login', () => {
  test('returns a JWT and the role stored in the database', async ({ anon, instructor }) => {
    const response = await anon.post('/auth/login', {
      email: instructor.email,
      password: instructor.password,
    });

    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body).toMatchObject({ ok: true, email: instructor.email, role: 'INSTRUCTOR' });
    expect(body.token).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
  });

  test('rejects a wrong password', async ({ anon, student }) => {
    const response = await anon.post('/auth/login', {
      email: student.email,
      password: 'wrong-password',
    });

    expect(response.status()).toBe(401);
    expect((await response.json()).message).toBe('Invalid credentials');
  });

  test('gives the same answer for an unknown email (no account enumeration)', async ({ anon }) => {
    const response = await anon.post('/auth/login', {
      email: uniqueEmail('nobody'),
      password: DEFAULT_PASSWORD,
    });

    expect(response.status()).toBe(401);
    expect((await response.json()).message).toBe('Invalid credentials');
  });

  test('rejects a login that asks for the wrong role', async ({ anon, student }) => {
    const response = await anon.post('/auth/login', {
      email: student.email,
      password: student.password,
      role: 'INSTRUCTOR',
    });

    expect(response.status()).toBe(401);
    expect((await response.json()).message).toContain('registered as student');
  });
});

test.describe('Auth API: current user', () => {
  test('GET /auth/me returns the logged-in user without sensitive fields', async ({ student }) => {
    const response = await student.api.get('/auth/me');

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      ok: true,
      user: {
        id: student.id,
        email: student.email,
        role: 'STUDENT',
        createdAt: expect.any(String),
      },
    });
    expect(JSON.stringify(body)).not.toContain('passwordHash');
  });

  test('client errors do not leak a stack trace', async ({ anon }) => {
    const response = await anon.post('/auth/login', { email: uniqueEmail('nobody'), password: 'x' });

    expect(response.status()).toBe(401);
    expect(await response.json()).not.toHaveProperty('stack');
  });
});
