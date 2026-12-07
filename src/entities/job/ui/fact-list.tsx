import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

export type Fact = {
	key: string;
	label: string;
	value: ReactNode;
	wide?: boolean;
};

type FactListProps = {
	facts: readonly Fact[];
	className?: string;
};

export function FactList({
	facts,
	className,
}: FactListProps): JSX.Element | null {
	if (facts.length === 0) return null;

	return (
		<dl
			className={cn(
				'grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4',
				className,
			)}
		>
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
