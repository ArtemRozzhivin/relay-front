import type { TagDescription } from '@reduxjs/toolkit/query';

import { INVALIDATION_BATCH_MS } from '@/shared/config';

import { api, type ApiTagType } from '../api';

export type InvalidationTag = TagDescription<ApiTagType>;

export type InvalidationWindowFor = (tag: InvalidationTag) => number;

export type InvalidateTagsAction = ReturnType<typeof api.util.invalidateTags>;

export type InvalidationDispatch = (action: InvalidateTagsAction) => unknown;

export type InvalidationBatcherOptions = {
	dispatch: InvalidationDispatch;
	windowFor?: InvalidationWindowFor;
};

export type InvalidationBatcher = {
	schedule(tags: readonly InvalidationTag[]): void;
	flush(extraTags?: readonly InvalidationTag[]): void;
	dispose(): void;
};

// The largest delay `setTimeout` honours: a signed 32-bit count of ms.
const MAX_TIMER_MS = 2_147_483_647;

type Pending = {
	tag: InvalidationTag;
	// performance.now(), not Date.now(): a system clock change mustn't move a window.
	dueAt: number;
	timer: ReturnType<typeof setTimeout>;
};

// Ids compare as strings: RTK matches provided tags by object key, where 1 and '1' meet.
function tagKey(tag: InvalidationTag): string {
	if (typeof tag === 'string') return tag;

	return tag.id === undefined ? tag.type : `${tag.type}\u0000${tag.id}`;
}

export function createInvalidationBatcher({
	dispatch,
	windowFor = () => INVALIDATION_BATCH_MS,
}: InvalidationBatcherOptions): InvalidationBatcher {
	const pending = new Map<string, Pending>();
	let disposed = false;

	// Emptied before dispatching, so a tag scheduled during the dispatch starts a new window.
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

		// A timer can fire a fraction of a ms before performance.now() reaches its due time.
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
		return ms >= 0 && ms <= MAX_TIMER_MS ? ms : INVALIDATION_BATCH_MS;
	}

	return {
		schedule(tags) {
			if (disposed) return;

			for (const tag of tags) {
				const key = tagKey(tag);
				// Never pushed back: a running pipeline sends events for minutes, and a debounce would never fire.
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
