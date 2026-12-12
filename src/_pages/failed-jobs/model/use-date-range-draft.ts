'use client';

import { useState } from 'react';

import { useDebouncedCallback } from '@/shared/lib/hooks';

import {
	type InstantRange,
	instantToLocalInput,
	isInvertedRange,
	localInputToInstant,
} from '../lib';

export type DateEdge = keyof InstantRange;

// About the pause between two keys typed into one part of a date: "45" asks the list once.
const APPLY_DELAY_MS = 400;

type DateInputDraft = { value: string; isIncomplete: boolean };

// The text of each input whose date is half typed, as the browser reports it.
type HalfTyped = Partial<Record<DateEdge, string>>;

const hasHalfTyped = (halfTyped: HalfTyped): boolean =>
	halfTyped.from !== undefined || halfTyped.to !== undefined;

// The half-typed inputs that were left so; only those show their error, not one still being typed.
type Flagged = Partial<Record<DateEdge, true>>;

export interface UseDateRangeDraftReturn {
	inputs: Record<DateEdge, DateInputDraft>;
	inputsKey: number;
	isInverted: boolean;
	isIncomplete: boolean;
	change: (edge: DateEdge, localValue: string, isBadInput: boolean) => void;
	leave: (edge: DateEdge) => void;
	reset: () => void;
}

export function useDateRangeDraft(
	applied: InstantRange,
	apply: (range: InstantRange) => void,
): UseDateRangeDraftReturn {
	const [draft, setDraft] = useState<InstantRange>(applied);
	const [halfTyped, setHalfTyped] = useState<HalfTyped>({});
	const [flagged, setFlagged] = useState<Flagged>({});
	const [inputsKey, setInputsKey] = useState(0);
	const [synced, setSynced] = useState<InstantRange>(applied);
	const delayedApply = useDebouncedCallback(apply, APPLY_DELAY_MS);

	const discardHalfTyped = (): void => {
		if (!hasHalfTyped(halfTyped)) return;
		setHalfTyped({});
		setFlagged({});
		// A half-typed input reads '' to React, so only new inputs stop showing what was typed.
		setInputsKey((key) => key + 1);
	};

	if (synced.from !== applied.from || synced.to !== applied.to) {
		setSynced(applied);
		setDraft(applied);
		discardHalfTyped();
	}

	const inputOf = (edge: DateEdge): DateInputDraft => ({
		value: halfTyped[edge] ?? instantToLocalInput(draft[edge]),
		isIncomplete: halfTyped[edge] !== undefined && flagged[edge] === true,
	});

	return {
		inputs: { from: inputOf('from'), to: inputOf('to') },
		inputsKey,
		isInverted: isInvertedRange(draft),
		isIncomplete: hasHalfTyped(halfTyped),
		change: (edge, localValue, isBadInput) => {
			const instant = localInputToInstant(localValue);
			// A cleared segment reads '' with badInput; only an input emptied whole reads '' without it.
			const isEmptied = localValue === '' && !isBadInput;
			const next = { ...draft, [edge]: instant };
			const nextHalfTyped = {
				...halfTyped,
				[edge]: instant === undefined && !isEmptied ? localValue : undefined,
			};
			setDraft(next);
			setHalfTyped(nextHalfTyped);
			if (nextHalfTyped[edge] === undefined && flagged[edge]) {
				setFlagged({ ...flagged, [edge]: undefined });
			}
			// A date half typed or out of order stays on screen with its error; the list keeps the last
			// valid range. A range still on its way is dropped too: once applied, it would reset the draft.
			if (!hasHalfTyped(nextHalfTyped) && !isInvertedRange(next)) {
				delayedApply.run(next);
			} else {
				delayedApply.cancel();
			}
		},
		leave: (edge) => {
			delayedApply.flush();
			if (halfTyped[edge] !== undefined && !flagged[edge]) {
				setFlagged({ ...flagged, [edge]: true });
			}
		},
		reset: () => {
			delayedApply.cancel();
			setDraft({});
			discardHalfTyped();
		},
	};
}
