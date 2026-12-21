import { afterEach, describe, expect, it, vi } from 'vitest';

import { stubDownloads } from '@/__tests__/downloads';

import { SAVED_OBJECT_URL_LIFETIME_MS, saveObjectUrl } from './save-object-url';

describe('saveObjectUrl', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('WHEN a URL is saved THEN a download link for it is clicked under the name, and leaves no link behind', () => {
		const downloads = stubDownloads();

		saveObjectUrl('blob:http://localhost:3001/file-1', 'products.csv');

		expect(downloads.saved).toStrictEqual([
			{ name: 'products.csv', url: 'blob:http://localhost:3001/file-1' },
		]);
		expect(document.querySelector('a')).toBeNull();
	});

	it('WHEN a URL is saved THEN it is revoked once its lifetime has passed, not before', () => {
		vi.useFakeTimers();
		const downloads = stubDownloads();

		saveObjectUrl('blob:http://localhost:3001/file-1', 'products.csv');
		vi.advanceTimersByTime(SAVED_OBJECT_URL_LIFETIME_MS - 1);

		expect(downloads.revoked).toStrictEqual([]);
		vi.advanceTimersByTime(1);
		expect(downloads.revoked).toStrictEqual([
			'blob:http://localhost:3001/file-1',
		]);
	});
});
