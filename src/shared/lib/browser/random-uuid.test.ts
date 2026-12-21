import { afterEach, describe, expect, it, vi } from 'vitest';

import { isUuid } from '../validation';
import { randomUuid } from './random-uuid';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('randomUuid', () => {
	it('WHEN called twice THEN it gives two different UUIDs', () => {
		const first = randomUuid();

		expect(isUuid(first)).toBe(true);
		expect(randomUuid()).not.toBe(first);
	});

	it('WHEN crypto.randomUUID is missing (an insecure context) THEN a v4 UUID is still made', () => {
		vi.stubGlobal('crypto', {
			getRandomValues: crypto.getRandomValues.bind(crypto),
		});

		const key = randomUuid();

		expect(isUuid(key)).toBe(true);
		expect(key.charAt(14)).toBe('4');
	});
});
