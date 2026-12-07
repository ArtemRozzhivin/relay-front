'use client';

import { useState } from 'react';

import {
	type InstantRange,
	isInvertedRange,
	localInputToInstant,
} from '../lib';

interface UseDateRangeDraftReturn {
	draft: InstantRange;
	isInverted: boolean;
	change: (edge: keyof InstantRange, localValue: string) => void;
	reset: () => void;
}

export function useDateRangeDraft(
	applied: InstantRange,
	apply: (range: InstantRange) => void,
): UseDateRangeDraftReturn {
	const [draft, setDraft] = useState<InstantRange>(applied);
	const [synced, setSynced] = useState<InstantRange>(applied);
	if (synced.from !== applied.from || synced.to !== applied.to) {
		setSynced(applied);
		setDraft(applied);
	}

	return {
		draft,
		isInverted: isInvertedRange(draft),
		change: (edge, localValue) => {
			const next = { ...draft, [edge]: localInputToInstant(localValue) };
			setDraft(next);
			// An inverted draft stays on screen with its error; the list keeps the last valid range.
			if (!isInvertedRange(next)) apply(next);
		},
		reset: () => {
			setDraft({});
		},
	};
}
