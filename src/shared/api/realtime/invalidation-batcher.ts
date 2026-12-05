import type { TagDescription } from '@reduxjs/toolkit/query';

import { INVALIDATION_BATCH_MS } from '@/shared/config';

import { api, type ApiTagType } from '../api';

/** A cache tag: `{ type, id }`, `{ type, id: 'LIST' }`, or a bare type. */
export type InvalidationTag = TagDescription<ApiTagType>;

/** Gives a tag's window in ms, read when the tag becomes pending. */
export type InvalidationWindowFor = (tag: InvalidationTag) => number;

/** The one action the batcher dispatches. */
export type InvalidateTagsAction = ReturnType<typeof api.util.invalidateTags>;

/**
 * The store's `dispatch`, as far as the batcher uses it: it only ever
 * dispatches `api.util.invalidateTags(…)`.
 */
export type InvalidationDispatch = (action: InvalidateTagsAction) => unknown;

export type InvalidationBatcherOptions = {
	/** The store's `dispatch`. */
	dispatch: InvalidationDispatch;
	/**
	 * Each tag's window (L26). Defaults to `INVALIDATION_BATCH_MS` (1 s) for
	 * every tag.
	 */
	windowFor?: InvalidationWindowFor;
};

export type InvalidationBatcher = {
	/**
	 * Makes each tag that isn't pending pending, due `windowFor(tag)` ms from
	 * now. A tag already pending keeps its due time.
	 */
	schedule(tags: readonly InvalidationTag[]): void;
	/**
	 * Invalidates every pending tag and every tag of `extraTags` (bare types
	 * such as `'Job'` included) in **one** `invalidateTags`, now, and leaves
	 * nothing pending and no timer. Dispatches nothing when both are empty.
	 */
	flush(extraTags?: readonly InvalidationTag[]): void;
	/** Drops the pending tags and timers without dispatching; inert after. */
	dispose(): void;
};

// The largest delay `setTimeout` honours: a signed 32-bit count of ms.
const MAX_TIMER_MS = 2_147_483_647;

type Pending = {
	tag: InvalidationTag;
	// On `performance.now()`'s clock, which only moves forward like the timers'
	// own: `Date.now()` jumps when NTP or the user sets the clock, and a jump
	// would sweep tags still inside their window.
	dueAt: number;
	timer: ReturnType<typeof setTimeout>;
};

// Two tags are the same when their type and id are. A bare type is
// `{ type }` without an id; the id is compared as a string because RTK looks
// provided tags up by object key, where `1` and `'1'` meet
// (`node_modules/@reduxjs/toolkit/dist/query/rtk-query.modern.mjs:1845-1851`).
function tagKey(tag: InvalidationTag): string {
	if (typeof tag === 'string') return tag;

	return tag.id === undefined ? tag.type : `${tag.type}\u0000${tag.id}`;
}

/**
 * Creates the batcher that turns socket-driven tags into refetches
 * (`docs/specs/realtime.md` → The batcher and its windows; RT-15, X-429-04).
 * One per socket, owned by the realtime provider (F3.4): the reactions return
 * tags and only this batcher dispatches `invalidateTags` for realtime (L19).
 *
 * - A tag becomes pending, due `windowFor(tag)` ms from now. Scheduling it
 *   again while pending changes nothing, so a burst of any size costs one
 *   invalidation per window, and its due time is never pushed back: a
 *   pipeline fires an event every few hundred ms for minutes, and a debounce
 *   would never fire.
 * - When a tag falls due, one `dispatch(api.util.invalidateTags(tags))`
 *   carries every tag due by then. Due times run on `performance.now()`, so
 *   setting the system clock moves no window.
 * - **Why a window per tag (L26):** one invalidation of `{Job,'LIST'}` or
 *   `{Product,'LIST'}` refetches every loaded page of every mounted list
 *   (ADR 0004), and each route's 300-a-minute counter is shared by all the
 *   account's tabs. So a list's window grows with its loaded pages (about 60
 *   GETs a minute per tab), while a pipeline or a job keeps 1 s.
 *
 * RTK applies an invalidation only once no request is pending, so a window
 * can end later than scheduled, never earlier.
 *
 * @param options.dispatch - The store's `dispatch`.
 * @param options.windowFor - Each tag's window in ms; `INVALIDATION_BATCH_MS`
 *   when omitted. NaN, a negative or a value past the timer's limit
 *   (2^31 − 1 ms) counts as `INVALIDATION_BATCH_MS`.
 * @returns `{ schedule, flush, dispose }`. Holds timers until each pending
 *   tag falls due, `flush()` or `dispose()`.
 */
export function createInvalidationBatcher({
	dispatch,
	windowFor = () => INVALIDATION_BATCH_MS,
}: InvalidationBatcherOptions): InvalidationBatcher {
	const pending = new Map<string, Pending>();
	let disposed = false;

	// Callers empty the batcher before they dispatch, so a tag scheduled during
	// that dispatch starts a new window instead of joining one already spent.
	function takeAll(): InvalidationTag[] {
		const tags: InvalidationTag[] = [];
		for (const entry of pending.values()) {
			clearTimeout(entry.timer);
			tags.push(entry.tag);
		}
		pending.clear();
		return tags;
	}

	function fire(firingKey: string): void {
		const firing = pending.get(firingKey);
		if (!firing) return;

		// Timers run late in a hidden tab: everything due by now goes in this
		// one dispatch instead of one each. The firing tag always does, and so
		// does every tag due no later: a timer can run a fraction of a ms before
		// `performance.now()` reaches its due time, as the two round differently.
		const dueBy = Math.max(performance.now(), firing.dueAt);
		const tags: InvalidationTag[] = [];
		for (const [key, entry] of pending) {
			if (entry.dueAt > dueBy) continue;

			clearTimeout(entry.timer);
			pending.delete(key);
			tags.push(entry.tag);
		}

		dispatch(api.util.invalidateTags(tags));
	}

	function windowOf(tag: InvalidationTag): number {
		const ms = windowFor(tag);
		// A timer given NaN, a negative or more than 2^31 − 1 ms (Infinity
		// included: the delay wraps) fires at once, and a burst would then
		// refetch on every event: such a window counts as the default 1 s.
		return ms >= 0 && ms <= MAX_TIMER_MS ? ms : INVALIDATION_BATCH_MS;
	}

	return {
		schedule(tags) {
			if (disposed) return;

			for (const tag of tags) {
				const key = tagKey(tag);
				if (pending.has(key)) continue;

				const ms = windowOf(tag);
				pending.set(key, {
					tag,
					dueAt: performance.now() + ms,
					timer: setTimeout(() => fire(key), ms),
				});
			}
		},

		flush(extraTags = []) {
			if (disposed) return;

			const tags = takeAll();
			const seen = new Set(tags.map(tagKey));
			for (const tag of extraTags) {
				const key = tagKey(tag);
				if (seen.has(key)) continue;

				seen.add(key);
				tags.push(tag);
			}
			if (tags.length === 0) return;

			dispatch(api.util.invalidateTags(tags));
		},

		dispose() {
			disposed = true;
			takeAll();
		},
	};
}
