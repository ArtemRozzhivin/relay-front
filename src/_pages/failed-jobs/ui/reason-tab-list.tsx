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

function CountBadge({ count, isLoading }: ReasonCount): JSX.Element | null {
	if (isLoading) {
		return (
			<LoaderCircle
				aria-hidden="true"
				className="size-3 text-muted-foreground motion-safe:animate-spin"
			/>
		);
	}
	if (count === undefined) return null;

	return (
		<Badge variant="secondary" className="tabular-nums">
			{formatCount(count)}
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
