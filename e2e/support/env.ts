import { loadEnvConfig, resetEnv } from '@next/env';
import path from 'node:path';

export const CI = Boolean(process.env.CI);

// The .env* files of the server under test, in Next's order: a dev server locally, the build in CI.
const { parsedEnv: fromFiles = {} } = loadEnvConfig(
	path.join(__dirname, '..', '..'),
	!CI,
	{ info: () => {}, error: console.error },
);
// Undone, so the servers Playwright starts read their .env* files themselves, as `npm run dev` does.
resetEnv();

const read = (name: string): string | undefined =>
	process.env[name] || fromFiles[name] || undefined;

const withoutTrailingSlash = (url: string): string => url.replace(/\/+$/, '');

export const BASE_URL = withoutTrailingSlash(
	read('E2E_BASE_URL') ?? 'http://localhost:3001',
);

export const WEBKIT_BASE_URL = withoutTrailingSlash(
	read('E2E_WEBKIT_BASE_URL') ?? BASE_URL,
);

export const API_URL = withoutTrailingSlash(
	(read('NEXT_PUBLIC_API_URL') ?? 'http://localhost:3000').trim(),
);

const LOCAL_API_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

// Each run registers accounts, starts jobs and may run a billed import on the API it is pointed at.
if (
	!LOCAL_API_HOSTS.has(new URL(API_URL).hostname) &&
	read('E2E_ALLOW_REMOTE_API') !== '1'
) {
	throw new Error(
		`e2e runs against a local Relay API only, not ${API_URL}. Set E2E_ALLOW_REMOTE_API=1 to use this one.`,
	);
}

export const TEST_JOB_TYPES = read('NEXT_PUBLIC_TEST_JOB_TYPES') === 'true';

export const RUN_IMPORT = read('E2E_RUN_IMPORT') === '1';

export const ADMIN_EMAIL = read('E2E_ADMIN_EMAIL') ?? '';

export const ADMIN_PASSWORD = read('E2E_ADMIN_PASSWORD') ?? '';

export const HAS_ADMIN = ADMIN_EMAIL !== '' && ADMIN_PASSWORD !== '';
