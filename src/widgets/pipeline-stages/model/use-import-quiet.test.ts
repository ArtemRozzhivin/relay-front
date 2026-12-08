import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Job } from '@/entities/job';

import { IMPORT_QUIET_MS } from '@/shared/config';

import { useImportQuiet } from './use-import-quiet';

type Watched = Pick<Job, 'status' | 'progress' | 'attempts'>;

const reading = (processed: number, attempts = 1): Watched => ({
	status: 'RUNNING',
	progress: { processed },
	attempts,
});

function renderQuiet(initial: Watched | null) {
	return renderHook(({ job }) => useImportQuiet(job), {
		initialProps: { job: initial },
	});
}

function advance(ms: number) {
	act(() => {
		vi.advanceTimersByTime(ms);
	});
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('useImportQuiet — R14', () => {
	it('WHEN a running import reports no progress for IMPORT_QUIET_MS THEN it is quiet', () => {
		const { result } = renderQuiet(reading(500));

		advance(IMPORT_QUIET_MS - 1);
		expect(result.current).toBe(false);

		advance(1);
		expect(result.current).toBe(true);
	});

	it('WHEN progress changes THEN the timer starts again', () => {
		const { result, rerender } = renderQuiet(reading(500));

		advance(IMPORT_QUIET_MS - 1000);
		rerender({ job: reading(1000) });
		advance(IMPORT_QUIET_MS - 1000);
		expect(result.current).toBe(false);

		advance(1000);
		expect(result.current).toBe(true);
	});

	it('WHEN progress changes after it went quiet THEN it is no longer quiet', () => {
		const { result, rerender } = renderQuiet(reading(500));
		advance(IMPORT_QUIET_MS);
		expect(result.current).toBe(true);

		rerender({ job: reading(1000) });

		expect(result.current).toBe(false);
	});

	it('WHEN a new attempt picks the import up at the same row THEN the timer starts again (R16)', () => {
		const { result, rerender } = renderQuiet(reading(500, 1));
		advance(IMPORT_QUIET_MS);
		expect(result.current).toBe(true);

		rerender({ job: reading(500, 2) });
		expect(result.current).toBe(false);

		advance(IMPORT_QUIET_MS);
		expect(result.current).toBe(true);
	});

	it.each<[string, Watched | null]>([
		['QUEUED', { status: 'QUEUED', progress: null, attempts: 0 }],
		[
			'SUCCEEDED',
			{ status: 'SUCCEEDED', progress: { processed: 500 }, attempts: 1 },
		],
		[
			'DEAD_LETTERED',
			{ status: 'DEAD_LETTERED', progress: { processed: 500 }, attempts: 3 },
		],
		[
			'CANCELLED',
			{ status: 'CANCELLED', progress: { processed: 500 }, attempts: 1 },
		],
		[
			'RUNNING before its first progress report',
			{ status: 'RUNNING', progress: null, attempts: 1 },
		],
		['not loaded', null],
	])('WHEN the import is %s THEN it is never quiet', (_name, job) => {
		const { result } = renderQuiet(job);

		advance(IMPORT_QUIET_MS * 6);

		expect(result.current).toBe(false);
	});

	it('WHEN a quiet import finishes THEN it is no longer quiet', () => {
		const { result, rerender } = renderQuiet(reading(500));
		advance(IMPORT_QUIET_MS);

		rerender({
			job: { status: 'SUCCEEDED', progress: { processed: 500 }, attempts: 1 },
		});

		expect(result.current).toBe(false);
	});
});
