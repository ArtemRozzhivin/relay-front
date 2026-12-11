import { describe, expect, it } from 'vitest';

import type { JobType } from '../model/job-type';
import { isKnownJobType, jobTypeLabel } from './job-type-label';

describe('jobTypeLabel', () => {
	it('WHEN the type is known THEN it is known and reads its label', () => {
		expect(isKnownJobType('import.csv')).toBe(true);
		expect(jobTypeLabel('import.csv')).toBe('Import');
	});

	it.each(['video.render', 'toString'])(
		'WHEN the API sends %s, a type this build doesn’t know THEN it is unknown and reads as named',
		(type) => {
			expect(isKnownJobType(type as JobType)).toBe(false);
			expect(jobTypeLabel(type as JobType)).toBe(type);
		},
	);
});
