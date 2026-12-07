import { describe, expect, it } from 'vitest';

import { fixRedriveWindow, redriveFilterKey } from './fix-redrive-window';

const NOW = Date.parse('2026-12-07T10:00:00.000Z');

describe('fixRedriveWindow', () => {
	it('WHEN the filter has no end THEN the end is now', () => {
		expect(
			fixRedriveWindow({ errorCode: 'ATTEMPTS_EXHAUSTED' }, NOW),
		).toStrictEqual({
			errorCode: 'ATTEMPTS_EXHAUSTED',
			deadLetteredTo: '2026-12-07T10:00:00.000Z',
		});
	});

	it("WHEN the user's end is earlier than now THEN it is kept exactly as given (FAIL-16)", () => {
		expect(
			fixRedriveWindow(
				{
					errorCode: 'TERMINAL_FAILURE',
					deadLetteredTo: '2026-12-07T09:00:00.000+02:00',
				},
				NOW,
			),
		).toStrictEqual({
			errorCode: 'TERMINAL_FAILURE',
			deadLetteredTo: '2026-12-07T09:00:00.000+02:00',
		});
	});

	it("WHEN the user's end is later than now THEN now replaces it (FAIL-16)", () => {
		expect(
			fixRedriveWindow(
				{
					errorCode: 'TERMINAL_FAILURE',
					deadLetteredTo: '2026-12-08T00:00:00.000+02:00',
				},
				NOW,
			)?.deadLetteredTo,
		).toBe('2026-12-07T10:00:00.000Z');
	});

	it('WHEN the filter has a type and a start THEN both pass through unchanged (FAIL-07)', () => {
		expect(
			fixRedriveWindow(
				{
					type: 'image.process',
					errorCode: 'DELIVERY_ABANDONED',
					deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
				},
				NOW,
			),
		).toStrictEqual({
			type: 'image.process',
			errorCode: 'DELIVERY_ABANDONED',
			deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
			deadLetteredTo: '2026-12-07T10:00:00.000Z',
		});
	});

	it.each([
		['the start is in the future', '2026-12-07T11:00:00.000Z', undefined],
		['the start equals now', '2026-12-07T10:00:00.000Z', undefined],
		[
			"the start is after the user's end",
			'2026-12-05T00:00:00.000Z',
			'2026-12-04T00:00:00.000Z',
		],
	])(
		'WHEN %s THEN the window is empty (null)',
		(_case, deadLetteredFrom, deadLetteredTo) => {
			expect(
				fixRedriveWindow(
					{ errorCode: 'ATTEMPTS_EXHAUSTED', deadLetteredFrom, deadLetteredTo },
					NOW,
				),
			).toBeNull();
		},
	);
});

describe('redriveFilterKey', () => {
	it('WHEN two filters hold the same values THEN their keys match, whatever the key order', () => {
		expect(
			redriveFilterKey({ type: 'MOCK', errorCode: 'TERMINAL_FAILURE' }),
		).toBe(redriveFilterKey({ errorCode: 'TERMINAL_FAILURE', type: 'MOCK' }));
	});

	it('WHEN any value differs THEN the keys differ', () => {
		expect(redriveFilterKey({ errorCode: 'TERMINAL_FAILURE' })).not.toBe(
			redriveFilterKey({ errorCode: 'ATTEMPTS_EXHAUSTED' }),
		);
	});
});
