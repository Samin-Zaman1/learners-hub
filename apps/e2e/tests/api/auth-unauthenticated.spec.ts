import { test, expect } from '../../support/fixtures';

test.describe('Auth: requests without a valid token get 401', () => {
  test('no token', async ({ anon }) => {
    const response = await anon.get('/auth/me');
    expect(response.status()).toBe(401);
  });

  test('fake token', async ({ anon }) => {
    const response = await anon.withToken('abc123').get('/auth/me');
    expect(response.status()).toBe(401);
  });
});
