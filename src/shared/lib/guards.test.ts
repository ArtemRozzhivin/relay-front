import { describe, expect, it } from 'vitest';

import { isRecord, isText, trimmedText } from './guards';

describe('isRecord', () => {
	it.each([{}, { success: false }, Object.create(null)])(
		'WHEN the value is the object %o THEN it is a record',
		(value) => {
			expect(isRecord(value)).toBe(true);
		},
	);

	it.each([null, undefined, [], ['a'], 'text', 0, true])(
		'WHEN the value is %o THEN it is no record',
		(value) => {
			expect(isRecord(value)).toBe(false);
		},
	);
});

describe('isText', () => {
	it('WHEN the value is a non-empty string THEN it is text, spaces kept as they are', () => {
		expect(isText('a')).toBe(true);
		expect(isText(' ')).toBe(true);
	});

	it.each(['', null, undefined, 1, {}])(
		'WHEN the value is %o THEN it is no text',
		(value) => {
			expect(isText(value)).toBe(false);
		},
	);
});

describe('trimmedText', () => {
	it('WHEN the string has spaces around it THEN they are trimmed', () => {
		expect(trimmedText('  req-1 \n')).toBe('req-1');
	});

	it.each(['', '   ', null, undefined, 42, {}])(
		'WHEN the value is %o THEN null',
		(value) => {
			expect(trimmedText(value)).toBeNull();
		},
	);
});
