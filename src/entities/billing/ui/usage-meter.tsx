import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';
import { Figure, Progress, Text } from '@/shared/ui';

import { allowanceView } from '../lib';

const OVER_LIMIT = "Over the plan's limit";

const overLimitAmount = (amount: string): string =>
	`${amount}: over the plan's limit`;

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
	const view = allowanceView(used, limit);
	const { amount, isOver } = view;

	return (
		<div className={cn('flex min-w-0 flex-col gap-2', className)}>
			{layout === 'row' ? (
				<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
					<Text as="span" className="font-medium">
						{label}
					</Text>
					<Text
						as="span"
						variant="secondary"
						className={cn('tabular-nums', isOver && 'text-destructive-text')}
					>
						{isOver ? overLimitAmount(amount) : amount}
					</Text>
				</div>
			) : (
				<>
					<Text as="span" size="xs" variant="secondary">
						{label}
					</Text>
					<Figure tone={isOver ? 'destructive' : 'default'}>
						{view.used}
						<Text as="span" variant="secondary">
							{` ${view.ofLimit}`}
						</Text>
					</Figure>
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
