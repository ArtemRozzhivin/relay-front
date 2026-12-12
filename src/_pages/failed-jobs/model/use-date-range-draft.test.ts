import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { InstantRange } from '../lib';
import { useDateRangeDraft } from './use-date-range-draft';

const APPLY_DELAY_MS = 400;

const ORIGINAL_TZ = process.env.TZ;

function renderDraft(applied: InstantRange = {}) {
	const apply = vi.fn<(range: InstantRange) => void>();
	const view = renderHook(() => useDateRangeDraft(applied, apply));
	return { ...view, apply };
}

beforeEach(() => {
	process.env.TZ = 'Europe/Kyiv';
	vi.useFakeTimers();
});

afterEach(() => {
	process.env.TZ = ORIGINAL_TZ;
	vi.useRealTimers();
});

describe('useDateRangeDraft', () => {
	it('WHEN two digits are typed into a date in quick succession THEN the range is applied once, with the last, after the pause', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('from', '2026-12-01T10:04', false));
		act(() => vi.advanceTimersByTime(100));
		act(() => result.current.change('from', '2026-12-01T10:45', false));

		expect(result.current.inputs.from.value).toBe('2026-12-01T10:45');
		act(() => vi.advanceTimersByTime(APPLY_DELAY_MS - 1));
		expect(apply).not.toHaveBeenCalled();
		act(() => vi.advanceTimersByTime(1));
		expect(apply).toHaveBeenCalledOnce();
		expect(apply).toHaveBeenCalledWith({ from: '2026-12-01T10:45:00+02:00' });
	});

	it('WHEN a date input is left with its edit pending THEN the range is applied at once, and not again', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('to', '2026-12-01T10:45', false));
		act(() => result.current.leave('to'));

		expect(apply).toHaveBeenCalledWith({ to: '2026-12-01T10:45:00+02:00' });
		act(() => vi.advanceTimersByTime(APPLY_DELAY_MS));
		expect(apply).toHaveBeenCalledOnce();
	});

	it('WHEN the other date turns half typed before the pause ends THEN the range on its way is never applied', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('from', '2026-12-01T10:45', false));
		act(() => result.current.change('to', '', true));
		act(() => vi.advanceTimersByTime(APPLY_DELAY_MS));

		expect(apply).not.toHaveBeenCalled();
		expect(result.current.isIncomplete).toBe(true);
	});

	it('WHEN the draft is reset before the pause ends THEN the range on its way is never applied', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('from', '2026-12-01T10:45', false));
		act(() => result.current.reset());
		act(() => vi.advanceTimersByTime(APPLY_DELAY_MS));

		expect(apply).not.toHaveBeenCalled();
		expect(result.current.inputs.from.value).toBe('');
	});

	it('WHEN a date is half typed THEN it shows no error until its input is left, and none once it is finished', () => {
		const { result } = renderDraft();

		act(() => result.current.change('from', '0002-12-01T10:00', false));
		expect(result.current.isIncomplete).toBe(true);
		expect(result.current.inputs.from.isIncomplete).toBe(false);

		act(() => result.current.leave('from'));
		expect(result.current.inputs.from.isIncomplete).toBe(true);

		act(() => result.current.change('from', '2025-12-01T10:00', false));
		expect(result.current.inputs.from.isIncomplete).toBe(false);
		act(() => result.current.change('from', '0002-12-01T10:00', false));
		expect(result.current.inputs.from.isIncomplete).toBe(false);
	});
});
