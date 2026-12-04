'use client';

import * as React from 'react';
import { Progress as ProgressPrimitive } from 'radix-ui';

import { cn } from '@/shared/lib';

const DEFAULT_MAX = 100;

/**
 * Progress bar on the Radix primitive.
 *
 * Unlike shadcn's version, `value` is forwarded to the Radix root, so the bar
 * exposes `role="progressbar"` with `aria-valuenow` / `aria-valuemax`; leave
 * `value` out (or pass `null`) for an indeterminate bar. The fill is scaled by
 * `max` instead of assuming 100, validated the way Radix validates the ARIA
 * state: a `max` that is not above 0 falls back to 100, and a `value` outside
 * `0..max` draws an empty bar (Radix reports it as indeterminate and logs an
 * error).
 */
function Progress({
	className,
	value,
	max = DEFAULT_MAX,
	...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
	// Same checks as Radix's isValidMaxNumber / isValidValueNumber, so the fill never contradicts aria-valuenow.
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
			<ProgressPrimitive.Indicator
				data-slot="progress-indicator"
				className="size-full flex-1 bg-primary transition-all"
				// A runtime percentage has no utility class: the inline-style exception in docs/PATTERNS.md.
				style={{ transform: `translateX(-${100 - percent}%)` }}
			/>
		</ProgressPrimitive.Root>
	);
}

export { Progress };
