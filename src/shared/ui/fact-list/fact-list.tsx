import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';

import { Skeleton } from '../skeleton';
import { Text } from '../text';

export type Fact = {
	key: string;
	label: string;
	value: ReactNode;
	wide?: boolean;
};

interface FactListProps {
	facts: readonly Fact[];
	className?: string;
}

const FACT_GRID_CLASS_NAME =
	'grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4';

export function FactList({
	facts,
	className,
}: FactListProps): JSX.Element | null {
	if (facts.length === 0) return null;

	return (
		<dl className={cn(FACT_GRID_CLASS_NAME, className)}>
			{facts.map(({ key, label, value, wide = false }) => (
				<div
					key={key}
					className={cn(
						'flex min-w-0 flex-col gap-0.5',
						wide && 'col-span-full',
					)}
				>
					<dt>
						<Text as="span" size="xs" variant="secondary">
							{label}
						</Text>
					</dt>
					<dd>
						<Text as="div" className="font-medium break-words tabular-nums">
							{value}
						</Text>
					</dd>
				</div>
			))}
		</dl>
	);
}

interface FactListSkeletonProps {
	count: number;
	className?: string;
}

export function FactListSkeleton({
	count,
	className,
}: FactListSkeletonProps): JSX.Element {
	return (
		<div className={cn(FACT_GRID_CLASS_NAME, className)}>
			{Array.from({ length: count }, (_, index) => (
				<Skeleton key={index} className="h-10.5" />
			))}
		</div>
	);
}
