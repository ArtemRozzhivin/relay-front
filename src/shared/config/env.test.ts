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
