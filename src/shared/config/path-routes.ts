/**
 * Frontend route paths. Centralize them here so links stay consistent and
 * refactor-safe. Use string builders for dynamic segments, e.g.:
 *
 *   JOB_DETAILS: (id: string) => `/jobs/${id}`, // ids are UUID strings
 */
export const ROUTING_PATH = {
	HOME: '/',
} as const;
