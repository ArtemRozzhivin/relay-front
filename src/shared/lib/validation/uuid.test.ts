import { describe, expect, it } from 'vitest';

import { isUuid } from './uuid';

describe('isUuid', () => {
	it.each([
		['a v4 UUID', '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'],
		['an upper-case UUID', '6F1C2A3B-4D5E-4F60-8A7B-9C0D1E2F3A4B'],
		['a v7 UUID', '01936b2e-7f1a-7c3d-9e4f-5a6b7c8d9e0f'],
	])('WHEN given %s THEN true', (_label, value) => {
		expect(isUuid(value)).toBe(true);
	});

	it.each([
		['a number', 42],
		['a slug', 'job-42'],
		['a UUID with a bad variant', '6f1c2a3b-4d5e-4f60-0a7b-9c0d1e2f3a4b'],
		['a UUID with a trailing slash', '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/'],
		['an empty string', ''],
		['undefined', undefined],
	])('WHEN given %s THEN false', (_label, value) => {
		expect(isUuid(value)).toBe(false);
	});
});
