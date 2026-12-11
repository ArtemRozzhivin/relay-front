import { afterEach, describe, expect, it, vi } from 'vitest';

async function loadTestJobTypesFlag(value: string | undefined) {
	vi.stubEnv('NEXT_PUBLIC_TEST_JOB_TYPES', value);
	vi.resetModules();
	const { TEST_JOB_TYPES_ENABLED } = await import('./env');
	return TEST_JOB_TYPES_ENABLED;
}

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe('TEST_JOB_TYPES_ENABLED', () => {
	it.each([undefined, ''])(
		'WHEN NEXT_PUBLIC_TEST_JOB_TYPES is %j THEN test job types are off',
		async (value) => {
			expect(await loadTestJobTypesFlag(value)).toBe(false);
		},
	);

	it('WHEN NEXT_PUBLIC_TEST_JOB_TYPES is "false" THEN test job types are off', async () => {
		expect(await loadTestJobTypesFlag('false')).toBe(false);
	});

	it('WHEN NEXT_PUBLIC_TEST_JOB_TYPES is "true" THEN test job types are on', async () => {
		expect(await loadTestJobTypesFlag('true')).toBe(true);
	});

	it.each(['1', 'yes', 'on'])(
		'WHEN NEXT_PUBLIC_TEST_JOB_TYPES is %j THEN the env is refused',
		async (value) => {
			vi.spyOn(console, 'error').mockImplementation(() => {});

			await expect(loadTestJobTypesFlag(value)).rejects.toThrow(
				'Invalid environment variables',
			);
		},
	);
});

async function loadApiUrl(nodeEnv: string, url: string) {
	vi.stubEnv('NODE_ENV', nodeEnv);
	vi.stubEnv('NEXT_PUBLIC_API_URL', url);
	vi.resetModules();
	const { env } = await import('./env');
	return env.NEXT_PUBLIC_API_URL;
}

describe('NEXT_PUBLIC_API_URL', () => {
	it.each(['http://api.example.com', 'http://10.0.0.5:3000'])(
		'WHEN a production build names %j THEN the env is refused',
		async (url) => {
			vi.spyOn(console, 'error').mockImplementation(() => {});

			await expect(loadApiUrl('production', url)).rejects.toThrow(
				'Invalid environment variables',
			);
		},
	);

	it.each([
		'https://api.example.com',
		'http://localhost:3000',
		'http://127.0.0.1:3000',
	])('WHEN a production build names %j THEN it is accepted', async (url) => {
		expect(await loadApiUrl('production', url)).toBe(url);
	});

	it('WHEN a development build names an http:// API off localhost THEN it is accepted', async () => {
		expect(await loadApiUrl('development', 'http://api.example.com')).toBe(
			'http://api.example.com',
		);
	});

	it.each([
		['development', 'http://localhost:3000/'],
		['production', 'https://api.example.com/'],
	])(
		'WHEN a %s build names an origin with a trailing slash (%j) THEN it is accepted',
		async (nodeEnv, url) => {
			expect(await loadApiUrl(nodeEnv, url)).toBe(url);
		},
	);

	it.each([
		['development', 'http://localhost:3000/relay'],
		['production', 'https://host.example.com/relay/'],
		['development', 'http://localhost:3000/?tenant=a'],
		['development', 'http://localhost:3000/#events'],
	])(
		'WHEN a %s build names an API URL with a path, query or fragment (%j) THEN the env is refused, saying the socket needs an origin',
		async (nodeEnv, url) => {
			const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

			await expect(loadApiUrl(nodeEnv, url)).rejects.toThrow(
				'Invalid environment variables',
			);
			expect(JSON.stringify(logged.mock.calls)).toContain(
				'socket.io reads a path as its namespace',
			);
		},
	);
});
