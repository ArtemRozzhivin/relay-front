import { afterEach, describe, expect, it } from 'vitest';

import {
	instantToLocalInput,
	isInvertedRange,
	isIsoInstant,
	localInputToInstant,
} from './instant';

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
	process.env.TZ = ORIGINAL_TZ;
});

describe('isIsoInstant', () => {
	it.each([
		'2026-12-01T00:00:00+02:00',
		'2026-12-01T00:00:00.000+02:00',
		'2026-12-01T00:00:00.000Z',
		'2026-12-01T00:00:00.123456789Z',
		'2026-12-01T00:00:00-05:30',
		'2026-12-01T00:00:00+23:59',
		'2028-02-29T23:59:59Z',
		'2000-02-29T00:00:00Z',
	])('WHEN the value is %s THEN it is an instant', (value) => {
		expect(isIsoInstant(value)).toBe(true);
	});

	it.each([
		'2026-12-01T00:00:00',
		'2026-12-01T00:00:00+0200',
		'2026-12-01T00:00:00+02',
		'2026-12-01 00:00:00+02:00',
		'2026-12-01T00:00:00 02:00',
		'2026-12-01t00:00:00z',
		'2026-12-01',
		'2026-13-01T00:00:00Z',
		'yesterday',
		'',
	])(
		'WHEN the value is %j THEN it is not an instant (no offset, or not a date)',
		(value) => {
			expect(isIsoInstant(value)).toBe(false);
		},
	);

	it.each([
		['no seconds', '2026-12-01T00:00Z'],
		['no seconds, with an offset', '2026-12-01T00:00+02:00'],
		['30 February', '2026-02-30T10:00:00Z'],
		['31 April', '2026-04-31T10:00:00Z'],
		['29 February of a common year', '2026-02-29T10:00:00Z'],
		['29 February 1900', '1900-02-29T10:00:00Z'],
		['day 00', '2026-12-00T10:00:00Z'],
		['hour 24', '2026-12-01T24:00:00Z'],
		['minute 60', '2026-12-01T10:60:00Z'],
		['second 60', '2026-12-01T23:59:60Z'],
		['an offset of 24 hours', '2026-12-01T00:00:00+24:00'],
		['an offset of 60 minutes', '2026-12-01T00:00:00+02:60'],
	])(
		'WHEN the value has %s (%s) THEN it is not an instant, as the API refuses it',
		(_case, value) => {
			expect(isIsoInstant(value)).toBe(false);
		},
	);
});

describe('isInvertedRange', () => {
	it('WHEN the start is before the end, or either is missing THEN the range is in order', () => {
		expect(
			isInvertedRange({
				from: '2026-12-01T10:00:00+02:00',
				to: '2026-12-01T09:00:00Z',
			}),
		).toBe(false);
		expect(isInvertedRange({ from: '2026-12-01T10:00:00Z' })).toBe(false);
		expect(isInvertedRange({ to: '2026-12-01T10:00:00Z' })).toBe(false);
		expect(isInvertedRange({})).toBe(false);
	});

	it('WHEN the start equals or follows the end, in any offset THEN the range is inverted', () => {
		expect(
			isInvertedRange({
				from: '2026-12-01T10:00:00Z',
				to: '2026-12-01T12:00:00+02:00',
			}),
		).toBe(true);
		expect(
			isInvertedRange({
				from: '2026-12-02T00:00:00Z',
				to: '2026-12-01T00:00:00Z',
			}),
		).toBe(true);
	});
});

describe('localInputToInstant', () => {
	it.each([
		['Europe/Kyiv', '2026-12-01T10:30', '2026-12-01T10:30:00+02:00'],
		['America/New_York', '2026-12-01T10:30', '2026-12-01T10:30:00-05:00'],
		['Asia/Kolkata', '2026-12-01T10:30', '2026-12-01T10:30:00+05:30'],
		['UTC', '2026-12-01T10:30', '2026-12-01T10:30:00+00:00'],
		['Europe/Kyiv', '2026-07-01T10:30:15', '2026-07-01T10:30:15+03:00'],
	])(
		'WHEN the browser is in %s and the input reads %s THEN the instant carries that local offset: %s',
		(zone, value, expected) => {
			process.env.TZ = zone;

			const instant = localInputToInstant(value);

			expect(instant).toBe(expected);
			expect(isIsoInstant(instant ?? '')).toBe(true);
		},
	);

	it('WHEN the local time is skipped by a clock change THEN the instant reads the moment it lands on, with that offset', () => {
		process.env.TZ = 'Europe/Kyiv';

		expect(localInputToInstant('2026-03-29T03:30')).toBe(
			'2026-03-29T04:30:00+03:00',
		);
	});

	it.each(['', 'not-a-date', '2026-12-01'])(
		'WHEN the input reads %j THEN there is no instant',
		(value) => {
			expect(localInputToInstant(value)).toBeUndefined();
		},
	);

	it.each(['0002-12-01T10:00', '0020-12-01T10:00', '0202-12-01T10:00'])(
		'WHEN the year is still being typed (%s) THEN there is no instant, not a year of the 1900s',
		(value) => {
			process.env.TZ = 'Europe/Kyiv';

			expect(localInputToInstant(value)).toBeUndefined();
		},
	);

	it('WHEN the year has four digits from 1000 THEN it keeps its value', () => {
		process.env.TZ = 'UTC';

		expect(localInputToInstant('1000-01-01T00:00')).toBe(
			'1000-01-01T00:00:00+00:00',
		);
	});
});

describe('instantToLocalInput', () => {
	it('WHEN given an instant THEN the input reads it in local time, to the minute', () => {
		process.env.TZ = 'Europe/Kyiv';

		expect(instantToLocalInput('2026-12-01T08:30:45.000Z')).toBe(
			'2026-12-01T10:30',
		);
	});

	it('WHEN an input value goes to an instant and back THEN it reads the same', () => {
		process.env.TZ = 'America/New_York';

		expect(instantToLocalInput(localInputToInstant('2026-12-01T23:15'))).toBe(
			'2026-12-01T23:15',
		);
	});

	it('WHEN there is no instant, or it is not a date THEN the input is empty', () => {
		expect(instantToLocalInput(undefined)).toBe('');
		expect(instantToLocalInput('not-a-date')).toBe('');
	});
});
