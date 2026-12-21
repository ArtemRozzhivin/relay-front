import { describe, expect, it } from 'vitest';

import { failedJobsNote } from './failed-jobs-note';

describe('failedJobsNote', () => {
	it.each([
		[0, 'Nothing to retry.'],
		[1, 'It won’t run again until you retry it.'],
		[2, 'They won’t run again until you retry them.'],
		[100, 'They won’t run again until you retry them.'],
	])('WHEN %d dead letters are loaded THEN "%s"', (count, note) => {
		expect(failedJobsNote(count)).toBe(note);
	});
});
