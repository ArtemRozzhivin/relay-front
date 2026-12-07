import { describe, expect, it } from 'vitest';

import { job } from '@/__tests__/fixtures';

import { newestJob } from './newest-job';

const TIE = '2026-12-01T09:00:03.000Z';

describe('newestJob', () => {
	const shown = job({ status: 'RUNNING' });

	it('WHEN a copy of the same job is newer THEN it wins', () => {
		const answer = { ...shown, cancelRequested: true, updatedAt: TIE };

		expect(newestJob(shown, null, answer, undefined)).toBe(answer);
	});

	it('WHEN every copy is older THEN the job shown stays', () => {
		const older = { ...shown, updatedAt: '2026-12-01T09:00:00.000Z' };

		expect(newestJob(shown, older)).toBe(shown);
	});

	it('WHEN a newer copy belongs to another job THEN it is ignored', () => {
		const other = job({
			status: 'CANCELLED',
			updatedAt: '2026-12-01T10:00:00.000Z',
		});

		expect(newestJob(shown, other)).toBe(shown);
	});

	it('WHEN two copies share updatedAt and the shown one is final THEN the shown one stays', () => {
		const final = { ...shown, status: 'CANCELLED' as const, updatedAt: TIE };
		const answer = { ...shown, cancelRequested: true, updatedAt: TIE };

		expect(newestJob(final, answer)).toBe(final);
	});

	it('WHEN two copies share updatedAt and the copy is final THEN the copy wins', () => {
		const stopping = { ...shown, cancelRequested: true, updatedAt: TIE };
		const final = { ...shown, status: 'CANCELLED' as const, updatedAt: TIE };

		expect(newestJob(stopping, final)).toBe(final);
	});

	it('WHEN two unfinished copies share updatedAt THEN the copy wins', () => {
		const tied = { ...shown, updatedAt: TIE };
		const answer = { ...shown, cancelRequested: true, updatedAt: TIE };

		expect(newestJob(tied, answer)).toBe(answer);
	});
});
