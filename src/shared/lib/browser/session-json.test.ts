import { afterEach, describe, expect, it, vi } from 'vitest';

import { readSessionJson, writeSessionJson } from './session-json';

const KEY = 'relay.test-session-json';

afterEach(() => {
	vi.restoreAllMocks();
	window.sessionStorage.clear();
});

describe('readSessionJson / writeSessionJson', () => {
	it('WHEN a value is written THEN reading the key gives it back', () => {
		writeSessionJson(KEY, { skus: ['A'], at: 1 });

		expect(readSessionJson(KEY)).toEqual({ skus: ['A'], at: 1 });
	});

	it('WHEN null is written THEN the key is removed', () => {
		writeSessionJson(KEY, ['A']);

		writeSessionJson(KEY, null);

		expect(window.sessionStorage.getItem(KEY)).toBeNull();
		expect(readSessionJson(KEY)).toBeNull();
	});

	it('WHEN the stored text is not JSON THEN reading gives null', () => {
		window.sessionStorage.setItem(KEY, '{not json');

		expect(readSessionJson(KEY)).toBeNull();
	});

	it('WHEN the storage refuses the write (private mode, a full quota) THEN nothing throws', () => {
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('Quota exceeded', 'QuotaExceededError');
		});

		expect(() => writeSessionJson(KEY, ['A'])).not.toThrow();
	});
});
