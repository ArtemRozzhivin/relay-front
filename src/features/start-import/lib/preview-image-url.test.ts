import { describe, expect, it } from 'vitest';

import { previewImageUrl } from './preview-image-url';

describe('previewImageUrl', () => {
	it('WHEN the cell is an https link with spaces around it THEN the link comes back without them', () => {
		expect(previewImageUrl('  https://cdn.test/mug.jpg?w=1200 ')).toBe(
			'https://cdn.test/mug.jpg?w=1200',
		);
	});

	it('WHEN the cell is an http link in upper case THEN it comes back normalised', () => {
		expect(previewImageUrl('HTTP://CDN.TEST/mug.jpg')).toBe(
			'http://cdn.test/mug.jpg',
		);
	});

	it.each([
		'',
		'   ',
		'mug.jpg',
		'/images/mug.jpg',
		'cdn.test/mug.jpg',
		'javascript:alert(1)',
		'data:image/png;base64,AAAA',
		'ftp://cdn.test/mug.jpg',
		'https://',
	])('WHEN the cell is %j THEN there is no link to show', (cell) => {
		expect(previewImageUrl(cell)).toBeNull();
	});

	it('WHEN the link is longer than the API takes THEN there is no link to show', () => {
		const base = 'https://cdn.test/';
		const atLimit = base + 'a'.repeat(2000 - base.length);

		expect(previewImageUrl(atLimit)).toBe(atLimit);
		expect(previewImageUrl(`${atLimit}a`)).toBeNull();
	});
});
