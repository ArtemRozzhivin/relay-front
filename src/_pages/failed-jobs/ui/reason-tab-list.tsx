'use client';

import type { JSX } from 'react';
import { LoaderCircle } from 'lucide-react';

import {
	DEAD_LETTER_ERROR_CODES,
	DEAD_LETTER_REASON_LABELS,
	type DeadLetterErrorCode,
} from '@/entities/job';

import { cn, formatCount } from '@/shared/lib';
import { Badge, TabsList, TabsTrigger } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';
import type { ReasonCount } from '../model';

// One box from the spinner to the number, wide enough for three digits, so the tabs don't move.
function CountBadge({ count, isLoading }: ReasonCount): JSX.Element {
	return (
		<Badge
			variant="secondary"
			className={cn(
				'min-w-10 bg-muted text-muted-foreground tabular-nums',
				count !== undefined &&
					count > 0 &&
					'bg-status-failed text-status-failed-foreground',
			)}
		>
			{isLoading ? (
				<LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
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
	className?: string;
};

export function ReasonTabList({
	counts,
	disabled,
	className,
}: ReasonTabListProps): JSX.Element {
	return (
		<TabsList
			variant="line"
			aria-label={FAILED_JOBS_COPY.reasons}
			className={cn('h-auto max-w-full justify-start gap-x-5 p-0', className)}
		>
			{DEAD_LETTER_ERROR_CODES.map((code) => (
				<TabsTrigger
					key={code}
					value={code}
					disabled={disabled}
					className="h-auto flex-none gap-2 rounded-none border-0 px-0 py-3 text-body-sm group-data-horizontal/tabs:after:bottom-0 after:bg-primary focus-visible:-outline-offset-2"
				>
					{DEAD_LETTER_REASON_LABELS[code]} <CountBadge {...counts[code]} />
				</TabsTrigger>
			))}
		</TabsList>
	);
}
