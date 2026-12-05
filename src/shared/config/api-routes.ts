/**
 * Relay API route paths, grouped by resource, exactly as `docs/relay/api.md`
 * lists them: no `/api` prefix and no version (the base URL comes from
 * `NEXT_PUBLIC_API_URL`). Referenced from entity/feature `api` segments so
 * endpoint URLs live in one place. Example:
 *
 *   export const API_ROUTES = {
 *     JOBS: {
 *       LIST: '/jobs',
 *       BY_ID: (id: string) => `/jobs/${id}`, // ids are UUID strings
 *     },
 *   } as const;
 */
export const API_ROUTES = {} as const;
