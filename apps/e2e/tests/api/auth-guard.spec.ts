import { test, expect } from '../../support/fixtures';
import { nowInSeconds, signJwt } from '../../support/jwt';

/** Every protected area of the API sits behind JwtAuthGuard. */
const PROTECTED_ENDPOINTS = [
  '/auth/me',
  '/courses/enrolled',
  '/student/tasks',
  '/instructor/courses',
  '/admin/users',
];

test.describe('JWT guard: protected endpoints', () => {
  for (const path of PROTECTED_ENDPOINTS) {
    test(`GET ${path} without a token returns 401`, async ({ anon }) => {
      const response = await anon.get(path);

      expect(response.status()).toBe(401);
      expect((await response.json()).message).toBe('Missing Authorization header');
    });
  }
});

test.describe('JWT guard: malformed and invalid tokens', () => {
  const cases = [
    { name: 'a non-Bearer scheme', header: 'Basic dXNlcjpwYXNz', message: 'Authorization header must be "Bearer <token>"' },
    { name: '"Bearer" with no token', header: 'Bearer', message: 'Authorization header must be "Bearer <token>"' },
    { name: 'a token that is not a JWT', header: 'Bearer not-a-jwt', message: 'Invalid token' },
  ];

  for (const { name, header, message } of cases) {
    test(`rejects ${name}`, async ({ anon }) => {
      const response = await anon.getWithAuthHeader('/auth/me', header);

      expect(response.status()).toBe(401);
      expect((await response.json()).message).toBe(message);
    });
  }

  test('rejects a real token whose payload was tampered with', async ({ anon, student }) => {
    const [header, , signature] = student.token.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ userId: student.id, email: student.email, role: 'ADMIN' }),
    ).toString('base64url');

    const response = await anon.getWithAuthHeader('/auth/me', `Bearer ${header}.${forgedPayload}.${signature}`);

    expect(response.status()).toBe(401);
    expect((await response.json()).message).toBe('Invalid token');
  });

  test('rejects a token signed with a different secret', async ({ anon, student }) => {
    const token = signJwt(
      { userId: student.id, email: student.email, role: 'STUDENT', exp: nowInSeconds() + 3600 },
      'attacker-secret',
    );

    const response = await anon.getWithAuthHeader('/auth/me', `Bearer ${token}`);

    expect(response.status()).toBe(401);
    expect((await response.json()).message).toBe('Invalid token');
  });

  test('tells the client when a token has expired', async ({ anon, student }) => {
    const token = signJwt({
      userId: student.id,
      email: student.email,
      role: 'STUDENT',
      iat: nowInSeconds() - 7200,
      exp: nowInSeconds() - 3600,
    });

    const response = await anon.getWithAuthHeader('/auth/me', `Bearer ${token}`);

    expect(response.status()).toBe(401);
    expect((await response.json()).message).toBe('Token expired');
  });
});
