import type { JSX, ReactNode } from 'react';
import { cva } from 'class-variance-authority';

import { cn, formatCount } from '@/shared/lib';
import { Progress, Text } from '@/shared/ui';

const OVER_LIMIT = "Over the plan's limit";

const overLimitAmount = (amount: string): string =>
	`${amount}: over the plan's limit`;

const amountVariants = cva('tabular-nums', {
	variants: {
		layout: {
			row: 'text-muted-foreground',
			figure: 'font-semibold',
		},
		tone: {
			default: '',
			over: 'text-destructive-text',
		},
	},
});

interface UsageMeterProps {
	label: string;
	used: number;
	limit: number;
	layout?: 'row' | 'figure';
	note?: ReactNode;
	className?: string;
}

export function UsageMeter({
	label,
	used,
	limit,
	layout = 'row',
	note,
	className,
}: UsageMeterProps): JSX.Element {
	const amount = `${formatCount(used)} of ${formatCount(limit)}`;
	const isOver = used > limit;
	const amountClassName = amountVariants({
		layout,
		tone: isOver ? 'over' : 'default',
	});

	return (
		<div className={cn('flex min-w-0 flex-col gap-2', className)}>
			{layout === 'row' ? (
				<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
					<Text as="span" className="font-medium">
						{label}
					</Text>
					<Text as="span" className={amountClassName}>
						{isOver ? overLimitAmount(amount) : amount}
					</Text>
				</div>
			) : (
				<>
					<Text as="span" size="xs" variant="secondary">
						{label}
					</Text>
					<Text as="span" size="xl" className={amountClassName}>
						{formatCount(used)}
						<Text as="span" variant="secondary">
							{` of ${formatCount(limit)}`}
						</Text>
					</Text>
				</>
			)}
			<Progress
				aria-label={label}
				value={Math.min(used, limit)}
				max={limit}
				tone={isOver ? 'failed' : 'primary'}
				getValueLabel={() => amount}
			/>
			{layout === 'figure' && isOver ? (
				<Text as="span" size="xs" className="text-destructive-text">
					{OVER_LIMIT}
				</Text>
			) : null}
			{note}
		</div>
	);
}
