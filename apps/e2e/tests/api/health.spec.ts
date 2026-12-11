import { test, expect } from '../../support/fixtures';

test.describe('Health check', () => {
  test('GET /health reports the service is up', async ({ anon }) => {
    const response = await anon.get('/health');

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'ok',
      environment: expect.any(String),
      uptime: expect.any(Number),
    });
  });

  test('unknown routes return a JSON 404 in the standard error shape', async ({ anon }) => {
    const response = await anon.get('/this-route-does-not-exist');

    expect(response.status()).toBe(404);
    expect(await response.json()).toMatchObject({
      statusCode: 404,
      path: '/api/this-route-does-not-exist',
      method: 'GET',
      timestamp: expect.any(String),
    });
  });
});
