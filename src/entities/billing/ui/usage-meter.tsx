import type { JSX, ReactNode } from 'react';

import { cn, formatCount } from '@/shared/lib';
import { Progress, Text } from '@/shared/ui';

interface UsageMeterProps {
	label: string;
	used: number;
	limit: number;
	note?: ReactNode;
}

export function UsageMeter({
	label,
	used,
	limit,
	note,
}: UsageMeterProps): JSX.Element {
	const amount = `${formatCount(used)} of ${formatCount(limit)}`;
	const isOver = used > limit;

	return (
		<div className="flex flex-col gap-2">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<Text as="span" className="font-medium">
					{label}
				</Text>
				<Text
					as="span"
					variant="secondary"
					className={cn(isOver && 'text-destructive-text')}
				>
					{isOver ? `${amount}: over the plan's limit` : amount}
				</Text>
			</div>
			<Progress
				aria-label={label}
				value={Math.min(used, limit)}
				max={limit}
				getValueLabel={() => amount}
			/>
			{note}
		</div>
	);
}
