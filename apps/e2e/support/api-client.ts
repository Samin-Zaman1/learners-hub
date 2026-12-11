import { APIRequestContext, APIResponse } from '@playwright/test';

/**
 * Thin wrapper over Playwright's request context.
 * Paths are written without the global "/api" prefix, e.g. client.get('/auth/me').
 * Methods return the raw APIResponse so tests can assert on status codes.
 */
export class ApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly token?: string,
  ) {}

  /** Same client, but authenticated with the given token (or raw header value). */
  withToken(token: string): ApiClient {
    return new ApiClient(this.request, token);
  }

  private options(data?: unknown) {
    const headers: Record<string, string> = this.token ? { Authorization: `Bearer ${this.token}` } : {};
    return {
      headers,
      ...(data !== undefined ? { data } : {}),
    };
  }

  get(path: string): Promise<APIResponse> {
    return this.request.get(`/api${path}`, this.options());
  }

  post(path: string, data?: unknown): Promise<APIResponse> {
    return this.request.post(`/api${path}`, this.options(data));
  }

  patch(path: string, data?: unknown): Promise<APIResponse> {
    return this.request.patch(`/api${path}`, this.options(data));
  }

  put(path: string, data?: unknown): Promise<APIResponse> {
    return this.request.put(`/api${path}`, this.options(data));
  }

  delete(path: string): Promise<APIResponse> {
    return this.request.delete(`/api${path}`, this.options());
  }

  /** Send a request with a hand-written Authorization header (for auth guard tests). */
  getWithAuthHeader(path: string, authorization: string): Promise<APIResponse> {
    return this.request.get(`/api${path}`, { headers: { Authorization: authorization } });
  }
}
