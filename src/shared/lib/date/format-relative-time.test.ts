import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatRelativeTime } from './format-relative-time';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

const ago = (ms: number): string => new Date(Date.now() - ms).toISOString();
const ahead = (ms: number): string => new Date(Date.now() + ms).toISOString();

describe('formatRelativeTime', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-06-29T12:00:00.000Z'));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe('WHEN the moment is within 45 seconds', () => {
		it('THEN "just now"', () => {
			expect(formatRelativeTime(ago(0))).toBe('just now');
			expect(formatRelativeTime(ago(30 * SEC))).toBe('just now');
		});
	});

	describe('WHEN the moment is seconds / minutes ago', () => {
		it('THEN seconds and minutes', () => {
			expect(formatRelativeTime(ago(50 * SEC))).toBe('50 seconds ago');
			expect(formatRelativeTime(ago(MIN))).toBe('1 minute ago');
			expect(formatRelativeTime(ago(5 * MIN))).toBe('5 minutes ago');
		});
	});

	describe('WHEN the moment is hours ago', () => {
		it('THEN hours', () => {
			expect(formatRelativeTime(ago(HOUR))).toBe('1 hour ago');
			expect(formatRelativeTime(ago(3 * HOUR))).toBe('3 hours ago');
		});
	});

	describe('WHEN the moment is days / weeks / months / years ago', () => {
		it('THEN natural language for the -1 boundaries', () => {
			expect(formatRelativeTime(ago(DAY))).toBe('yesterday');
			expect(formatRelativeTime(ago(WEEK))).toBe('last week');
			expect(formatRelativeTime(ago(35 * DAY))).toBe('last month');
			expect(formatRelativeTime(ago(400 * DAY))).toBe('last year');
		});

		it('THEN larger spans with a count', () => {
			expect(formatRelativeTime(ago(3 * DAY))).toBe('3 days ago');
			expect(formatRelativeTime(ago(2 * WEEK))).toBe('2 weeks ago');
			expect(formatRelativeTime(ago(4 * WEEK))).toBe('4 weeks ago');
			expect(formatRelativeTime(ago(1100 * DAY))).toBe('3 years ago');
		});
	});

	describe('WHEN the moment is just under a unit boundary', () => {
		it.each([
			[59.6 * SEC, '1 minute ago'],
			[59.6 * MIN, '1 hour ago'],
			[23.6 * HOUR, 'yesterday'],
			[6.6 * DAY, 'last week'],
			[364 * DAY, 'last year'],
		])('THEN %d ms ago rounds into the next unit: "%s"', (ms, expected) => {
			expect(formatRelativeTime(ago(ms))).toBe(expected);
		});
	});

	describe('WHEN the moment is up to two minutes ahead, as a slow clock sees it', () => {
		it.each([10 * SEC, 90 * SEC, 2 * MIN - SEC])(
			'THEN %d ms ahead is "just now"',
			(ms) => {
				expect(formatRelativeTime(ahead(ms))).toBe('just now');
			},
		);
	});

	describe('WHEN the moment is further in the future', () => {
		it('THEN a forward-looking label', () => {
			expect(formatRelativeTime(ahead(5 * MIN))).toBe('in 5 minutes');
		});
	});

	describe('WHEN the input is not a valid date', () => {
		it('THEN an empty string instead of throwing', () => {
			expect(formatRelativeTime('not-a-date')).toBe('');
		});
	});
});
