const withoutTrailingSlash = (url: string): string => url.replace(/\/+$/, '');

export const BASE_URL = withoutTrailingSlash(
	process.env.E2E_BASE_URL ?? 'http://localhost:3001',
);

export const WEBKIT_BASE_URL = withoutTrailingSlash(
	process.env.E2E_WEBKIT_BASE_URL ?? BASE_URL,
);

export const API_URL = withoutTrailingSlash(
	process.env.E2E_API_URL ?? 'http://localhost:3000',
);

export const RUN_IMPORT = process.env.E2E_RUN_IMPORT === '1';

export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? '';

export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? '';

export const HAS_ADMIN = ADMIN_EMAIL !== '' && ADMIN_PASSWORD !== '';

export const TEST_JOB_TYPES = process.env.E2E_TEST_JOB_TYPES !== '0';
