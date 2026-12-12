'use client';

import type { JSX } from 'react';
import { LoaderCircle } from 'lucide-react';

import {
	DEAD_LETTER_ERROR_CODES,
	DEAD_LETTER_REASON_LABELS,
	type DeadLetterErrorCode,
} from '@/entities/job';

import { formatCount } from '@/shared/lib';
import { Badge, TabsList, TabsTrigger } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';
import type { ReasonCount } from '../model';

// One box from the spinner to the number, wide enough for three digits, so the tabs don't move.
function CountBadge({ count, isLoading }: ReasonCount): JSX.Element {
	return (
		<Badge variant="secondary" className="min-w-10 tabular-nums">
			{isLoading ? (
				<LoaderCircle
					aria-hidden="true"
					className="text-muted-foreground motion-safe:animate-spin"
				/>
			) : count === undefined ? (
				<span aria-hidden="true">–</span>
			) : (
				formatCount(count)
			)}
		</Badge>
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
		<TabsList aria-label={FAILED_JOBS_COPY.reasons}>
			{DEAD_LETTER_ERROR_CODES.map((code) => (
				<TabsTrigger key={code} value={code} disabled={disabled}>
					{DEAD_LETTER_REASON_LABELS[code]} <CountBadge {...counts[code]} />
				</TabsTrigger>
			))}
		</TabsList>
	);
}
