import { describe, expect, it } from 'vitest';

import { job } from '@/__tests__/fixtures';

import { importCounts, importFileName } from './import-row-view';

describe('importFileName', () => {
	it('WHEN the import names an uploaded file THEN the last part of its key is the file name', () => {
		const upload = job({
			type: 'import.csv',
			payload: { key: 'uploads/user-1/3f2a9c4e.csv' },
		});

		expect(importFileName(upload)).toBe('3f2a9c4e.csv');
	});

	it.each([
		['an empty key', ''],
		['a key ending in a slash', 'uploads/user-1/'],
	])('WHEN the import holds %s THEN there is no file name', (_case, key) => {
		expect(importFileName(job({ type: 'import.csv', payload: { key } }))).toBe(
			null,
		);
	});

	it('WHEN the job is not an import THEN there is no file name', () => {
		expect(importFileName(job({ type: 'MOCK' }))).toBe(null);
	});
});

describe('importCounts', () => {
	it('WHEN the import succeeded THEN its result gives the imported and invalid rows', () => {
		const done = job({
			type: 'import.csv',
			status: 'SUCCEEDED',
			result: { rows: 10, imported: 7, invalid: 3, invalidSamples: [] },
		});

		expect(importCounts(done)).toStrictEqual({ imported: 7, invalid: 3 });
	});

	it.each(['QUEUED', 'RUNNING', 'DEAD_LETTERED', 'CANCELLED'] as const)(
		'WHEN the import is %s with no result THEN there are no counts',
		(status) => {
			expect(importCounts(job({ type: 'import.csv', status }))).toBe(null);
		},
	);

	it('WHEN the job is not an import THEN there are no counts', () => {
		expect(importCounts(job({ type: 'MOCK', status: 'SUCCEEDED' }))).toBe(null);
	});
});
