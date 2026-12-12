import { describe, expect, it } from 'vitest';

import type { JobType } from '../model/job-type';
import { isKnownJobType, jobTypeLabel, jobTypeNoun } from './job-type-label';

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

describe('jobTypeNoun', () => {
	it.each([
		['import.csv', 'Import job'],
		['MOCK', 'Mock job'],
		['video.render', 'video.render job'],
	])(
		'WHEN the type is %s THEN it is named "%s", with "job" once',
		(type, noun) => {
			expect(jobTypeNoun(type as JobType)).toBe(noun);
		},
	);
});
