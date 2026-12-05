import type { RequestHandler } from 'msw';

/**
 * MSW request handlers — reused by tests (see `src/__tests__/setup.ts`) and,
 * optionally, a browser mock worker. Match the app's absolute base URL (Vitest
 * sets `NEXT_PUBLIC_API_URL`) and answer with Relay's envelope, e.g.:
 *
 *   import { http, HttpResponse } from 'msw';
 *   const apiUrl = getPublicApiBaseUrl(); // from '@/shared/config'
 *   export const handlers: RequestHandler[] = [
 *     http.get(`${apiUrl}/jobs`, () =>
 *       HttpResponse.json({
 *         success: true,
 *         data: { items: [], nextCursor: null },
 *         requestId: 'test-request-id',
 *       }),
 *     ),
 *   ];
 */
export const handlers: RequestHandler[] = [];
