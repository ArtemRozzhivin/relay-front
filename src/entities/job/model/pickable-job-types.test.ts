import { afterEach, describe, expect, it, vi } from 'vitest';

import { JOB_TYPES } from './job-type';
import { pickableJobTypes } from './pickable-job-types';

const flags = vi.hoisted(() => ({ testJobTypes: true }));

vi.mock('@/shared/config', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/shared/config')>()),
	get TEST_JOB_TYPES_ENABLED() {
		return flags.testJobTypes;
	},
}));

afterEach(() => {
	flags.testJobTypes = true;
});

describe('pickableJobTypes', () => {
	it('WHEN test job types are on THEN every type can be picked, MOCK and CHARGE first', () => {
		expect(pickableJobTypes()).toStrictEqual(JOB_TYPES);
	});

	it('WHEN test job types are off THEN MOCK and CHARGE are left out and the product types stay in order', () => {
		flags.testJobTypes = false;

		expect(pickableJobTypes()).toStrictEqual([
			'import.csv',
			'image.process',
			'ai.enrich',
			'pipeline.finalize',
		]);
	});

	it('WHEN asked twice with the flag unchanged THEN the same list comes back', () => {
		flags.testJobTypes = false;

		expect(pickableJobTypes()).toBe(pickableJobTypes());
	});
});
