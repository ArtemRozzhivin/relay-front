import { describe, expect, it } from 'vitest';

import { fixRedriveWindow } from './fix-redrive-window';

// Relay's settledBefore: every dead letter stamped before it has committed.
const SETTLED_BEFORE = '2026-12-07T09:59:52.000Z';

describe('fixRedriveWindow', () => {
	it("WHEN the filter has no end THEN the end is Relay's settledBefore, as Relay wrote it", () => {
		expect(
			fixRedriveWindow({ errorCode: 'ATTEMPTS_EXHAUSTED' }, SETTLED_BEFORE),
		).toStrictEqual({
			errorCode: 'ATTEMPTS_EXHAUSTED',
			deadLetteredTo: SETTLED_BEFORE,
		});
	});

	it("WHEN the user's end is earlier than settledBefore THEN it is kept exactly as given (FAIL-16)", () => {
		expect(
			fixRedriveWindow(
				{
					errorCode: 'TERMINAL_FAILURE',
					deadLetteredTo: '2026-12-07T09:00:00.000+02:00',
				},
				SETTLED_BEFORE,
			),
		).toStrictEqual({
			errorCode: 'TERMINAL_FAILURE',
			deadLetteredTo: '2026-12-07T09:00:00.000+02:00',
		});
	});

	it.each([
		['in the future', '2026-12-08T00:00:00.000+02:00'],
		['just after settledBefore', '2026-12-07T09:59:52.001Z'],
	])(
		"WHEN the user's end is %s THEN settledBefore replaces it (FAIL-16)",
		(_case, deadLetteredTo) => {
			expect(
				fixRedriveWindow(
					{ errorCode: 'TERMINAL_FAILURE', deadLetteredTo },
					SETTLED_BEFORE,
				)?.deadLetteredTo,
			).toBe(SETTLED_BEFORE);
		},
	);

	it("WHEN the user's end is the same instant as settledBefore, in another offset THEN the user's is kept as given", () => {
		expect(
			fixRedriveWindow(
				{
					errorCode: 'TERMINAL_FAILURE',
					deadLetteredTo: '2026-12-07T11:59:52.000+02:00',
				},
				SETTLED_BEFORE,
			)?.deadLetteredTo,
		).toBe('2026-12-07T11:59:52.000+02:00');
	});

	it('WHEN the filter has a type and a start THEN both pass through unchanged (FAIL-07)', () => {
		expect(
			fixRedriveWindow(
				{
					type: 'image.process',
					errorCode: 'DELIVERY_ABANDONED',
					deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
				},
				SETTLED_BEFORE,
			),
		).toStrictEqual({
			type: 'image.process',
			errorCode: 'DELIVERY_ABANDONED',
			deadLetteredFrom: '2026-12-01T00:00:00.000+02:00',
			deadLetteredTo: SETTLED_BEFORE,
		});
	});

	it.each([
		['the start is after settledBefore', '2026-12-07T09:59:55.000Z', undefined],
		['the start is settledBefore itself', SETTLED_BEFORE, undefined],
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
					SETTLED_BEFORE,
				),
			).toBeNull();
		},
	);
});
