import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PRODUCTS_PRICE_DELAY_MS } from '../config';
import type { PriceRange } from '../lib';
import { usePriceRangeDraft } from './use-price-range-draft';

// The range is held as nuqs holds the address: applying it updates it in the same render.
function renderDraft(initial: PriceRange = {}) {
	const apply = vi.fn<(range: PriceRange) => void>();
	const view = renderHook(() => {
		const [applied, setApplied] = useState(initial);
		const draft = usePriceRangeDraft(applied, (range) => {
			apply(range);
			setApplied(range);
		});
		return { ...draft, setAddress: setApplied };
	});
	return { ...view, apply };
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('usePriceRangeDraft', () => {
	it('WHEN the address holds a range THEN the inputs show it in the main unit', () => {
		const { result } = renderDraft({ min: 5000, max: 12950 });

		expect(result.current.inputs).toStrictEqual({
			min: { value: '50', error: null },
			max: { value: '129.50', error: null },
		});
	});

	it('WHEN a price is typed key by key THEN it is applied once, in cents, after the pause', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('min', '4'));
		act(() => vi.advanceTimersByTime(100));
		act(() => result.current.change('min', '49.9'));

		act(() => vi.advanceTimersByTime(PRODUCTS_PRICE_DELAY_MS - 1));
		expect(apply).not.toHaveBeenCalled();
		act(() => vi.advanceTimersByTime(1));
		expect(apply.mock.calls).toStrictEqual([[{ min: 4990, max: undefined }]]);
	});

	it('WHEN the range applied comes back from the address THEN what was typed stays as typed', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('max', '49.5'));
		act(() => vi.advanceTimersByTime(PRODUCTS_PRICE_DELAY_MS));

		expect(apply).toHaveBeenCalledWith({ min: undefined, max: 4950 });
		expect(result.current.inputs.max.value).toBe('49.5');
	});

	it.each([
		['49.999', 'format'],
		['-5', 'negative'],
		['10000000', 'tooHigh'],
	])(
		'WHEN %s is typed THEN it shows a %s error and the range is never applied',
		(text, error) => {
			const { result, apply } = renderDraft({ min: 100 });

			act(() => result.current.change('min', text));
			act(() => result.current.commit());
			act(() => vi.advanceTimersByTime(PRODUCTS_PRICE_DELAY_MS));

			expect(result.current.inputs.min).toStrictEqual({ value: text, error });
			expect(apply).not.toHaveBeenCalled();
		},
	);

	it('WHEN the minimum is typed above the maximum THEN the range shows as inverted and is never applied', () => {
		const { result, apply } = renderDraft({ max: 2000 });

		act(() => result.current.change('min', '20.01'));
		act(() => vi.advanceTimersByTime(PRODUCTS_PRICE_DELAY_MS));

		expect(result.current.isInverted).toBe(true);
		expect(apply).not.toHaveBeenCalled();
	});

	it('WHEN a valid price follows one on its way and then turns invalid THEN the one on its way is dropped', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('min', '5'));
		act(() => result.current.change('min', '5x'));
		act(() => vi.advanceTimersByTime(PRODUCTS_PRICE_DELAY_MS));

		expect(apply).not.toHaveBeenCalled();
	});

	it('WHEN the edit is committed (Enter or leaving the input) THEN it is applied at once, and not again', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('max', '0'));
		act(() => result.current.commit());
		act(() => vi.advanceTimersByTime(PRODUCTS_PRICE_DELAY_MS));

		expect(apply.mock.calls).toStrictEqual([[{ min: undefined, max: 0 }]]);
	});

	it('WHEN the address changes elsewhere while a typed price waits THEN the inputs show the address and the typed price is dropped', () => {
		const { result, apply } = renderDraft({ min: 100 });

		act(() => result.current.change('min', '7'));
		act(() => result.current.setAddress({ max: 300 }));
		act(() => vi.advanceTimersByTime(PRODUCTS_PRICE_DELAY_MS));

		expect(result.current.inputs.min.value).toBe('');
		expect(result.current.inputs.max.value).toBe('3');
		expect(apply).not.toHaveBeenCalled();
	});

	it('WHEN reset THEN the inputs empty, an error included, and a waiting price is dropped', () => {
		const { result, apply } = renderDraft();

		act(() => result.current.change('min', 'abc'));
		act(() => result.current.change('max', '9'));
		act(() => result.current.reset());
		act(() => vi.advanceTimersByTime(PRODUCTS_PRICE_DELAY_MS));

		expect(result.current.inputs).toStrictEqual({
			min: { value: '', error: null },
			max: { value: '', error: null },
		});
		expect(result.current.isBlank).toBe(true);
		expect(apply).not.toHaveBeenCalled();
	});
});
