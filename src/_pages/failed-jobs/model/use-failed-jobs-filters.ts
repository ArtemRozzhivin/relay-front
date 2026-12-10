'use client';

import { useMemo } from 'react';
import { createParser, parseAsStringLiteral, useQueryStates } from 'nuqs';

import type { RedriveFilter } from '@/features/redrive-dead-letters';

import {
	DEAD_LETTER_ERROR_CODES,
	type DeadLetterErrorCode,
	type JobType,
	pickableJobTypes,
} from '@/entities/job';

import { type InstantRange, isInvertedRange, isIsoInstant } from '../lib';

const parseAsInstant = createParser({
	parse: (value: string) => (isIsoInstant(value) ? value : null),
	serialize: (value: string) => value,
});

const parseAsReason = parseAsStringLiteral(DEAD_LETTER_ERROR_CODES).withDefault(
	DEAD_LETTER_ERROR_CODES[0],
);

interface UseFailedJobsFiltersReturn {
	filter: RedriveFilter;
	range: InstantRange;
	hasFilters: boolean;
	setReason: (errorCode: DeadLetterErrorCode) => void;
	setType: (type: JobType | null) => void;
	setRange: (range: InstantRange) => void;
	clearFilters: () => void;
}

export function useFailedJobsFilters(): UseFailedJobsFiltersReturn {
	const types = pickableJobTypes();
	const parsers = useMemo(
		() => ({
			errorCode: parseAsReason,
			type: parseAsStringLiteral(types),
			from: parseAsInstant,
			to: parseAsInstant,
		}),
		[types],
	);
	const [{ errorCode, type, from, to }, setFilters] = useQueryStates(parsers);
	const range: InstantRange = { from: from ?? undefined, to: to ?? undefined };
	// The API refuses a window whose start isn't before its end, so one from the address isn't sent.
	const sentRange = isInvertedRange(range) ? {} : range;

	return {
		filter: {
			errorCode,
			type: type ?? undefined,
			deadLetteredFrom: sentRange.from,
			deadLetteredTo: sentRange.to,
		},
		range,
		hasFilters: type !== null || from !== null || to !== null,
		setReason: (next) => {
			void setFilters({ errorCode: next });
		},
		setType: (next) => {
			void setFilters({ type: next });
		},
		setRange: (next) => {
			void setFilters({ from: next.from ?? null, to: next.to ?? null });
		},
		clearFilters: () => {
			void setFilters({ type: null, from: null, to: null });
		},
	};
}
