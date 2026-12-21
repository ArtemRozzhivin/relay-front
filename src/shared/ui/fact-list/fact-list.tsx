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

const factListVariants = cva('', {
	variants: {
		layout: {
			grid: 'grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4',
			rows: 'flex flex-col',
		},
	},
	defaultVariants: { layout: 'grid' },
});

// A wide fact spans the grid's row, or stacks its label over its value in rows.
const factVariants = cva('flex min-w-0', {
	variants: {
		layout: {
			grid: 'flex-col gap-0.5',
			rows: 'gap-3 border-b border-border py-2 first:pt-0 last:border-b-0 last:pb-0',
		},
		wide: { true: '', false: '' },
	},
	compoundVariants: [
		{ layout: 'grid', wide: true, className: 'col-span-full' },
		{ layout: 'rows', wide: true, className: 'flex-col gap-1' },
		{ layout: 'rows', wide: false, className: 'items-baseline' },
	],
	defaultVariants: { layout: 'grid', wide: false },
});

type FactListProps = VariantProps<typeof factListVariants> & {
	facts: readonly Fact[];
	className?: string;
};

export function FactList({
	facts,
	layout = 'grid',
	className,
}: FactListProps): JSX.Element | null {
	if (facts.length === 0) return null;
	const isRows = layout === 'rows';

	return (
		<dl className={cn(factListVariants({ layout }), className)}>
			{facts.map(({ key, label, value, wide = false }) => (
				<div key={key} className={factVariants({ layout, wide })}>
					<dt className={cn(isRows && 'w-28 shrink-0')}>
						<Text as="span" size="xs" variant="secondary">
							{label}
						</Text>
					</dt>
					<dd className={cn(isRows && 'min-w-0 flex-1')}>
						<Text
							as="div"
							className={cn(
								'break-words tabular-nums',
								!isRows && 'font-medium',
							)}
						>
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
		<div className={cn(factListVariants({ layout: 'grid' }), className)}>
			{Array.from({ length: count }, (_, index) => (
				<Skeleton key={index} className="h-10.5" />
			))}
		</div>
	);
}
