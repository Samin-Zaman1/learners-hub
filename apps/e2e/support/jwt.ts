import { createHmac } from 'crypto';
import { env } from './env';

/**
 * Signs an HS256 JWT so tests can build tokens the login endpoint never would:
 * expired ones, or ones signed with the wrong secret.
 * The API falls back to 'dev-only-jwt-secret' when JWT_SECRET is unset (apps/api/src/app.module.ts).
 */
export const API_JWT_SECRET = env.jwtSecret;

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

export function signJwt(payload: Record<string, unknown>, secret = API_JWT_SECRET): string {
  const header = base64url({ alg: 'HS256', typ: 'JWT' });
  const body = base64url(payload);
  const signature = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
}

export const nowInSeconds = () => Math.floor(Date.now() / 1000);
