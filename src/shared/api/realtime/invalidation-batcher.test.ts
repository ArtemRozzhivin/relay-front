import { configureStore, type Middleware } from '@reduxjs/toolkit';
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type Mock,
	vi,
} from 'vitest';

import { INVALIDATION_BATCH_MS } from '@/shared/config';

import { api } from '../api';
import {
	createInvalidationBatcher,
	type InvalidationDispatch,
	type InvalidationTag,
} from './invalidation-batcher';

const JOB_LIST = { type: 'Job', id: 'LIST' } as const;
const PRODUCT_LIST = { type: 'Product', id: 'LIST' } as const;
const PIPELINE = {
	type: 'Pipeline',
	id: '6f1c2b0e-8a4d-4c3e-9b7a-1d2e3f4a5b6c',
} as const;
const JOB = {
	type: 'Job',
	id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
} as const;
const CONNECT_TYPES = ['Job', 'Pipeline', 'Product'] as const;

let dispatch: Mock<InvalidationDispatch>;

/** The tags of each `invalidateTags` dispatched so far, in order. */
const invalidations = () =>
	dispatch.mock.calls.map(([action]) => {
		expect(action.type).toBe(api.util.invalidateTags.type);
		return action.payload;
	});

beforeEach(() => {
	vi.useFakeTimers();
	dispatch = vi.fn<InvalidationDispatch>();
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
});

describe('createInvalidationBatcher · schedule', () => {
	it('WHEN 50 events schedule the same tags within one window THEN one invalidateTags with the tags deduped, at the end of the window', () => {
		const batcher = createInvalidationBatcher({ dispatch });

		for (let i = 0; i < 50; i += 1) {
			batcher.schedule([JOB_LIST, PIPELINE]);
			batcher.schedule([{ type: 'Job', id: 'LIST' }]);
			vi.advanceTimersByTime(18);
		}
		// 50 × 18 ms = 900 ms: still inside the 1 s window.
		expect(dispatch).not.toHaveBeenCalled();

		vi.advanceTimersByTime(INVALIDATION_BATCH_MS - 900);

		expect(dispatch).toHaveBeenCalledTimes(1);
		expect(dispatch).toHaveBeenCalledWith(
			api.util.invalidateTags([JOB_LIST, PIPELINE]),
		);
		vi.advanceTimersByTime(10_000);
		expect(dispatch).toHaveBeenCalledTimes(1);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('WHEN no windowFor is given THEN every tag waits INVALIDATION_BATCH_MS', () => {
		const batcher = createInvalidationBatcher({ dispatch });
		batcher.schedule([JOB]);

		vi.advanceTimersByTime(INVALIDATION_BATCH_MS - 1);
		expect(dispatch).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);

		expect(invalidations()).toEqual([[JOB]]);
	});

	it("WHEN a tag's window is longer (L26: 3 loaded pages) THEN it is honoured while other tags keep 1 s", () => {
		const windowFor = vi.fn((tag: InvalidationTag) =>
			typeof tag !== 'string' && tag.type === 'Job' && tag.id === 'LIST'
				? 3_000
				: INVALIDATION_BATCH_MS,
		);
		const batcher = createInvalidationBatcher({ dispatch, windowFor });

		batcher.schedule([JOB_LIST, PIPELINE]);
		vi.advanceTimersByTime(1_000);
		expect(invalidations()).toEqual([[PIPELINE]]);

		// The pipeline's next window starts; the list keeps waiting.
		batcher.schedule([JOB_LIST, PIPELINE]);
		vi.advanceTimersByTime(1_999);
		expect(invalidations()).toEqual([[PIPELINE], [PIPELINE]]);

		vi.advanceTimersByTime(1);
		expect(invalidations()).toEqual([[PIPELINE], [PIPELINE], [JOB_LIST]]);
	});

	it('WHEN a pending tag is scheduled again THEN its due time is not pushed back (no debounce)', () => {
		const batcher = createInvalidationBatcher({ dispatch });

		batcher.schedule([JOB_LIST]);
		vi.advanceTimersByTime(900);
		batcher.schedule([JOB_LIST]);
		vi.advanceTimersByTime(100);

		expect(invalidations()).toEqual([[JOB_LIST]]);
	});

	it('WHEN events keep coming THEN each tag is invalidated at most once per window', () => {
		const batcher = createInvalidationBatcher({ dispatch });

		// An event every 100 ms for 5 s, as a running pipeline sends them.
		for (let i = 0; i < 50; i += 1) {
			batcher.schedule([JOB_LIST]);
			vi.advanceTimersByTime(100);
		}

		expect(dispatch).toHaveBeenCalledTimes(5);
	});

	it('WHEN a tag becomes pending THEN windowFor is read at that moment, once', () => {
		let pages = 3;
		const windowFor = vi.fn(() => pages * 1_000);
		const batcher = createInvalidationBatcher({ dispatch, windowFor });

		batcher.schedule([JOB_LIST]);
		pages = 1;
		batcher.schedule([JOB_LIST]);
		vi.advanceTimersByTime(1_000);

		expect(windowFor).toHaveBeenCalledTimes(1);
		expect(windowFor).toHaveBeenCalledWith(JOB_LIST);
		expect(dispatch).not.toHaveBeenCalled();
		vi.advanceTimersByTime(2_000);
		expect(invalidations()).toEqual([[JOB_LIST]]);
	});

	it('WHEN tags fall due at the same moment THEN one invalidateTags carries them all', () => {
		const batcher = createInvalidationBatcher({ dispatch });

		batcher.schedule([JOB_LIST]);
		batcher.schedule([PIPELINE, PRODUCT_LIST]);
		vi.advanceTimersByTime(1_000);

		expect(invalidations()).toEqual([[JOB_LIST, PIPELINE, PRODUCT_LIST]]);
	});

	it('WHEN timers run late (a hidden tab) THEN every tag due by then goes in one invalidateTags', () => {
		const batcher = createInvalidationBatcher({ dispatch });

		batcher.schedule([JOB_LIST]);
		vi.advanceTimersByTime(300);
		batcher.schedule([PIPELINE]);
		// The first timer runs only once the clock is past both due times.
		const late = performance.now() + 5_000;
		const now = vi.spyOn(performance, 'now').mockReturnValue(late);
		vi.advanceTimersToNextTimer();
		now.mockRestore();

		expect(invalidations()).toEqual([[JOB_LIST, PIPELINE]]);
		expect(vi.getTimerCount()).toBe(0);
	});

	it.each([
		['set back', -10_000],
		['set forward', 10_000],
	])(
		'WHEN the system clock is %s mid-window THEN no tag goes out before its window ends',
		(_how, jumpMs) => {
			// Both lists wait 3 s: one becomes pending before the jump, one after.
			const windowFor = (tag: InvalidationTag) =>
				typeof tag !== 'string' && tag.id === 'LIST'
					? 3_000
					: INVALIDATION_BATCH_MS;
			const batcher = createInvalidationBatcher({ dispatch, windowFor });

			batcher.schedule([PIPELINE, PRODUCT_LIST]);
			vi.advanceTimersByTime(500);
			vi.setSystemTime(Date.now() + jumpMs);
			vi.advanceTimersByTime(400);
			batcher.schedule([JOB_LIST]);
			vi.advanceTimersByTime(100);
			expect(invalidations()).toEqual([[PIPELINE]]);

			vi.advanceTimersByTime(1_999);
			expect(invalidations()).toEqual([[PIPELINE]]);
			vi.advanceTimersByTime(1);
			expect(invalidations()).toEqual([[PIPELINE], [PRODUCT_LIST]]);

			vi.advanceTimersByTime(899);
			expect(invalidations()).toEqual([[PIPELINE], [PRODUCT_LIST]]);
			vi.advanceTimersByTime(1);
			expect(invalidations()).toEqual([[PIPELINE], [PRODUCT_LIST], [JOB_LIST]]);
		},
	);

	it('WHEN tags are the same type and id THEN they are one tag: a bare type and { type } too, and ids compare as strings', () => {
		const batcher = createInvalidationBatcher({ dispatch });

		batcher.schedule(['Pipeline', { type: 'Pipeline' }]);
		batcher.schedule([
			{ type: 'Job', id: 7 },
			{ type: 'Job', id: '7' },
		]);
		vi.advanceTimersByTime(1_000);

		expect(invalidations()).toEqual([['Pipeline', { type: 'Job', id: 7 }]]);
	});

	it.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 2 ** 31])(
		'WHEN windowFor answers %s THEN the tag waits INVALIDATION_BATCH_MS instead',
		(bad) => {
			const batcher = createInvalidationBatcher({
				dispatch,
				windowFor: () => bad,
			});
			batcher.schedule([JOB_LIST]);

			vi.advanceTimersByTime(INVALIDATION_BATCH_MS - 1);
			expect(dispatch).not.toHaveBeenCalled();
			vi.advanceTimersByTime(1);
			expect(invalidations()).toEqual([[JOB_LIST]]);
		},
	);
});

describe('createInvalidationBatcher · flush', () => {
	it('WHEN a connect flushes with { Job, LIST } pending THEN one invalidateTags with the union, and no timer left', () => {
		const batcher = createInvalidationBatcher({ dispatch });
		batcher.schedule([JOB_LIST]);

		batcher.flush([...CONNECT_TYPES]);

		expect(dispatch).toHaveBeenCalledTimes(1);
		expect(dispatch).toHaveBeenCalledWith(
			api.util.invalidateTags([JOB_LIST, 'Job', 'Pipeline', 'Product']),
		);
		expect(vi.getTimerCount()).toBe(0);
		vi.advanceTimersByTime(10_000);
		expect(dispatch).toHaveBeenCalledTimes(1);
	});

	it('WHEN nothing is pending and no extra tags are given THEN nothing is dispatched', () => {
		const batcher = createInvalidationBatcher({ dispatch });

		batcher.flush();
		batcher.flush([]);

		expect(dispatch).not.toHaveBeenCalled();
	});

	it('WHEN nothing is pending THEN the extra tags alone go in one invalidateTags (the first connect)', () => {
		const batcher = createInvalidationBatcher({ dispatch });

		batcher.flush([...CONNECT_TYPES]);

		expect(invalidations()).toEqual([['Job', 'Pipeline', 'Product']]);
	});

	it('WHEN flushed with no extra tags THEN the pending tags go now, in one invalidateTags', () => {
		const batcher = createInvalidationBatcher({ dispatch });
		batcher.schedule([JOB_LIST, PIPELINE]);

		batcher.flush();

		expect(invalidations()).toEqual([[JOB_LIST, PIPELINE]]);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('WHEN an extra tag is already pending, or given twice THEN it goes once', () => {
		const batcher = createInvalidationBatcher({ dispatch });
		batcher.schedule([PIPELINE]);

		batcher.flush([{ ...PIPELINE }, 'Job', 'Job']);

		expect(invalidations()).toEqual([[PIPELINE, 'Job']]);
	});

	it('WHEN a tag is scheduled after a flush THEN it starts a new window', () => {
		const batcher = createInvalidationBatcher({ dispatch });
		batcher.schedule([JOB_LIST]);
		vi.advanceTimersByTime(500);
		batcher.flush([...CONNECT_TYPES]);

		batcher.schedule([JOB_LIST]);
		vi.advanceTimersByTime(999);
		expect(dispatch).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(1);

		expect(invalidations()).toEqual([
			[JOB_LIST, 'Job', 'Pipeline', 'Product'],
			[JOB_LIST],
		]);
	});
});

describe('createInvalidationBatcher · with a real store', () => {
	it("WHEN given the store's dispatch THEN the invalidation reaches the store's middleware", () => {
		const seen: string[] = [];
		const record: Middleware = () => (next) => (action) => {
			if (api.util.invalidateTags.match(action)) seen.push(action.type);
			return next(action);
		};
		const store = configureStore({
			reducer: { [api.reducerPath]: api.reducer },
			middleware: (getDefaultMiddleware) =>
				getDefaultMiddleware().concat(api.middleware, record),
		});
		const batcher = createInvalidationBatcher({ dispatch: store.dispatch });

		batcher.schedule([JOB_LIST]);
		vi.advanceTimersByTime(INVALIDATION_BATCH_MS);
		batcher.flush([...CONNECT_TYPES]);

		expect(seen).toEqual([
			api.util.invalidateTags.type,
			api.util.invalidateTags.type,
		]);
	});
});

describe('createInvalidationBatcher · dispose', () => {
	it('WHEN disposed with tags pending THEN nothing is dispatched and no timer is left', () => {
		const batcher = createInvalidationBatcher({ dispatch });
		batcher.schedule([JOB_LIST, PIPELINE]);

		batcher.dispose();
		vi.advanceTimersByTime(10_000);

		expect(dispatch).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});

	it('WHEN disposed THEN later schedules and flushes do nothing (events between sign-out and the disconnect)', () => {
		const batcher = createInvalidationBatcher({ dispatch });
		batcher.dispose();

		batcher.schedule([JOB_LIST]);
		batcher.flush([...CONNECT_TYPES]);
		vi.advanceTimersByTime(10_000);

		expect(dispatch).not.toHaveBeenCalled();
		expect(vi.getTimerCount()).toBe(0);
	});
});
