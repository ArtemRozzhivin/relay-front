'use client';

import * as React from 'react';
import { Progress as ProgressPrimitive } from 'radix-ui';

import { cn } from '@/shared/lib';

const DEFAULT_MAX = 100;

function Progress({
	className,
	value,
	max = DEFAULT_MAX,
	...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
	const isIndeterminate = value == null;
	// Radix's own max and value checks, so the fill never contradicts aria-valuenow.
	const safeMax = max > 0 ? max : DEFAULT_MAX;
	const percent =
		value != null && value >= 0 && value <= safeMax
			? (value / safeMax) * 100
			: 0;

	return (
		<ProgressPrimitive.Root
			data-slot="progress"
			className={cn(
				'relative flex h-1 w-full items-center overflow-x-hidden rounded-full bg-muted',
				className,
			)}
			value={value}
			max={max}
			{...props}
		>
			{isIndeterminate ? (
				<ProgressPrimitive.Indicator
					data-slot="progress-indicator"
					className="h-full w-1/3 translate-x-full bg-primary motion-safe:animate-progress-indeterminate"
				/>
			) : (
				<ProgressPrimitive.Indicator
					data-slot="progress-indicator"
					className="size-full flex-1 bg-primary transition-all"
					// A runtime percentage has no utility class.
					style={{ transform: `translateX(-${100 - percent}%)` }}
				/>
			)}
		</ProgressPrimitive.Root>
	);
}

export { Progress };
