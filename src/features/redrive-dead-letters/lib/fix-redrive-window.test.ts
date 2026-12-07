import { describe, expect, it } from 'vitest';

import { fixRedriveWindow, redriveFilterKey } from './fix-redrive-window';

const NOW = Date.parse('2026-12-07T10:00:00.000Z');

// Ten seconds before NOW: a job stamped dead before then has committed by NOW.
const LATEST_END = '2026-12-07T09:59:50.000Z';

describe('fixRedriveWindow', () => {
	it('WHEN the filter has no end THEN the end is 10 s before now', () => {
		expect(
			fixRedriveWindow({ errorCode: 'ATTEMPTS_EXHAUSTED' }, NOW),
		).toStrictEqual({
			errorCode: 'ATTEMPTS_EXHAUSTED',
			deadLetteredTo: LATEST_END,
		});
	});

	it("WHEN the user's end is earlier than 10 s before now THEN it is kept exactly as given (FAIL-16)", () => {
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

	it.each([
		['later than now', '2026-12-08T00:00:00.000+02:00'],
		['within the 10 s before now', '2026-12-07T09:59:55.000Z'],
	])(
		"WHEN the user's end is %s THEN 10 s before now replaces it (FAIL-16)",
		(_case, deadLetteredTo) => {
			expect(
				fixRedriveWindow({ errorCode: 'TERMINAL_FAILURE', deadLetteredTo }, NOW)
					?.deadLetteredTo,
			).toBe(LATEST_END);
		},
	);

	it("WHEN the user's end is exactly 10 s before now THEN it is kept as given", () => {
		expect(
			fixRedriveWindow(
				{
					errorCode: 'TERMINAL_FAILURE',
					deadLetteredTo: '2026-12-07T11:59:50.000+02:00',
				},
				NOW,
			)?.deadLetteredTo,
		).toBe('2026-12-07T11:59:50.000+02:00');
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
			deadLetteredTo: LATEST_END,
		});
	});

	it.each([
		['the start is in the future', '2026-12-07T11:00:00.000Z', undefined],
		['the start equals now', '2026-12-07T10:00:00.000Z', undefined],
		[
			'the start is within the 10 s before now',
			'2026-12-07T09:59:55.000Z',
			undefined,
		],
		['the start is exactly 10 s before now', LATEST_END, undefined],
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
