'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Progress as ProgressPrimitive } from 'radix-ui';

import { cn } from '@/shared/lib';

const DEFAULT_MAX = 100;

// signal is for work still moving, quiet for work that has finished: amber never marks a done bar.
const indicatorVariants = cva('h-full', {
	variants: {
		tone: {
			primary: 'bg-primary',
			signal: 'bg-signal',
			quiet: 'bg-muted-foreground/50',
			failed: 'bg-destructive',
		},
	},
	defaultVariants: { tone: 'primary' },
});

type ProgressTone = NonNullable<VariantProps<typeof indicatorVariants>['tone']>;

function clamp(value: number, max: number): number {
	return Number.isNaN(value) ? 0 : Math.min(Math.max(value, 0), max);
}

function Progress({
	className,
	value,
	max = DEFAULT_MAX,
	tone,
	...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & {
	tone?: ProgressTone;
}) {
	const isIndeterminate = value == null;
	// Radix's own max check, so the fill never contradicts aria-valuenow.
	const safeMax = max > 0 ? max : DEFAULT_MAX;
	// Radix reads a value outside 0…max as no value at all, so it is clamped first.
	const shownValue = isIndeterminate ? value : clamp(value, safeMax);
	const percent = shownValue == null ? 0 : (shownValue / safeMax) * 100;

	return (
		<ProgressPrimitive.Root
			data-slot="progress"
			className={cn(
				'relative flex h-1.5 w-full items-center overflow-x-hidden rounded-full bg-muted',
				className,
			)}
			value={shownValue}
			max={max}
			{...props}
		>
			{isIndeterminate ? (
				<ProgressPrimitive.Indicator
					data-slot="progress-indicator"
					className={cn(
						indicatorVariants({ tone }),
						'w-1/3 translate-x-full motion-safe:animate-progress-indeterminate',
					)}
				/>
			) : (
				<ProgressPrimitive.Indicator
					data-slot="progress-indicator"
					className={cn(
						indicatorVariants({ tone }),
						'w-full flex-1 rounded-full transition-all',
					)}
					// A runtime percentage has no utility class.
					style={{ transform: `translateX(-${100 - percent}%)` }}
				/>
			)}
		</ProgressPrimitive.Root>
	);
}

export { Progress, type ProgressTone };
