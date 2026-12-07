'use client';

import { useState } from 'react';

import {
	type InstantRange,
	instantToLocalInput,
	isInvertedRange,
	localInputToInstant,
} from '../lib';

type Edge = keyof InstantRange;

export type DateInputDraft = { value: string; isIncomplete: boolean };

// The text of each input whose date is half typed, as the browser reports it.
type HalfTyped = Partial<Record<Edge, string>>;

const hasHalfTyped = (halfTyped: HalfTyped): boolean =>
	halfTyped.from !== undefined || halfTyped.to !== undefined;

interface UseDateRangeDraftReturn {
	inputs: Record<Edge, DateInputDraft>;
	inputsKey: number;
	isInverted: boolean;
	isIncomplete: boolean;
	change: (edge: Edge, localValue: string, isBadInput: boolean) => void;
	reset: () => void;
}

export function useDateRangeDraft(
	applied: InstantRange,
	apply: (range: InstantRange) => void,
): UseDateRangeDraftReturn {
	const [draft, setDraft] = useState<InstantRange>(applied);
	const [halfTyped, setHalfTyped] = useState<HalfTyped>({});
	const [inputsKey, setInputsKey] = useState(0);
	const [synced, setSynced] = useState<InstantRange>(applied);

	const discardHalfTyped = (): void => {
		if (!hasHalfTyped(halfTyped)) return;
		setHalfTyped({});
		// A half-typed input reads '' to React, so only new inputs stop showing what was typed.
		setInputsKey((key) => key + 1);
	};

	if (synced.from !== applied.from || synced.to !== applied.to) {
		setSynced(applied);
		setDraft(applied);
		discardHalfTyped();
	}

	const inputOf = (edge: Edge): DateInputDraft => ({
		value: halfTyped[edge] ?? instantToLocalInput(draft[edge]),
		isIncomplete: halfTyped[edge] !== undefined,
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
			// A date half typed or out of order stays on screen with its error; the list keeps the last
			// valid range.
			if (!hasHalfTyped(nextHalfTyped) && !isInvertedRange(next)) apply(next);
		},
		reset: () => {
			setDraft({});
			discardHalfTyped();
		},
	};
}
