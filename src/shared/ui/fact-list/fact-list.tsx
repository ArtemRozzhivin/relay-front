import type { JSX, ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib';

import { Skeleton } from '../skeleton';
import { Text } from '../text';

export type Fact = {
	key: string;
	label: string;
	value: ReactNode;
	wide?: boolean;
};

const factGridVariants = cva('grid gap-x-6 gap-y-3', {
	variants: {
		columns: {
			auto: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
			'wide-first': 'grid-cols-1 sm:grid-cols-4',
		},
	},
	defaultVariants: { columns: 'auto' },
});

type FactListProps = VariantProps<typeof factGridVariants> & {
	facts: readonly Fact[];
	className?: string;
};

export function FactList({
	facts,
	columns,
	className,
}: FactListProps): JSX.Element | null {
	if (facts.length === 0) return null;

	return (
		<dl className={cn(factGridVariants({ columns }), className)}>
			{facts.map(({ key, label, value, wide = false }, index) => (
				<div
					key={key}
					className={cn(
						'flex min-w-0 flex-col gap-0.5',
						columns === 'wide-first' && index === 0 && 'sm:col-span-2',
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
		<div className={cn(factGridVariants(), className)}>
			{Array.from({ length: count }, (_, index) => (
				<Skeleton key={index} className="h-10.5" />
			))}
		</div>
	);
}
