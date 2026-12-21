'use client';

import type { JSX } from 'react';
import { LoaderCircle } from 'lucide-react';

import {
	DEAD_LETTER_ERROR_CODES,
	DEAD_LETTER_REASON_LABELS,
	type DeadLetterErrorCode,
} from '@/entities/job';

import { formatCount } from '@/shared/lib';
import { CountBadge, TabsList, TabsTrigger } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';
import type { ReasonCount } from '../model';

// One box from the spinner to the number, wide enough for three digits, so the tabs don't move.
function ReasonCountBadge({ count, isLoading }: ReasonCount): JSX.Element {
	return (
		<CountBadge
			tone={count !== undefined && count > 0 ? 'failed' : 'muted'}
			className="min-w-10"
		>
			{isLoading ? (
				<LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
			) : count === undefined ? (
				<span aria-hidden="true">–</span>
			) : (
				formatCount(count)
			)}
		</CountBadge>
	);
}

type ReasonTabListProps = {
	counts: Record<DeadLetterErrorCode, ReasonCount>;
	disabled: boolean;
};

export function ReasonTabList({
	counts,
	disabled,
}: ReasonTabListProps): JSX.Element {
	return (
		<TabsList
			variant="line"
			aria-label={FAILED_JOBS_COPY.reasons}
			className="h-auto max-w-full justify-start gap-x-5 p-0"
		>
			{DEAD_LETTER_ERROR_CODES.map((code) => (
				<TabsTrigger
					key={code}
					value={code}
					disabled={disabled}
					className="h-auto flex-none gap-2 rounded-none border-0 px-0 py-3 text-body-sm group-data-horizontal/tabs:after:bottom-0 after:bg-primary focus-visible:-outline-offset-2"
				>
					{DEAD_LETTER_REASON_LABELS[code]}{' '}
					<ReasonCountBadge {...counts[code]} />
				</TabsTrigger>
			))}
		</TabsList>
	);
}
